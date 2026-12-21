import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  type JSX,
} from "solid-js";
import { CircleCheck, Share2, Smartphone, X } from "lucide-solid";
import {
  fbDatabaseUrl,
  filteredRecords,
  portalState,
  saveSharedMobileBatch,
  setPortalState,
  setSelectionIds,
  toggleSelectionId,
} from "@shared/db";
import { copyTextSafe, isSuperMasterUser, showToast } from "@shared/lib";

export function ShareMobileModal(): JSX.Element {
  const mobId = createUniqueId();
  const labelId = createUniqueId();

  const [mobile, setMobile] = createSignal("");
  const [label, setLabel] = createSignal("");
  const [generatedUrl, setGeneratedUrl] = createSignal("");

  createEffect(() => {
    if (portalState.shareMobileModalOpen) {
      setGeneratedUrl("");
      if (portalState.selectedShareIds.length === 0) {
        setSelectionIds(
          "selectedShareIds",
          filteredRecords().map((r) => r.id),
        );
      }
    }
  });

  const visibleList = createMemo(() => filteredRecords().slice(0, 200));
  const selectedSet = createMemo(() => new Set(portalState.selectedShareIds));

  const createAndCopy = async () => {
    const digits = mobile().replace(/\D/g, "");
    if (digits.length !== 10) {
      showToast("कृपया प्राप्तकर्ता का सही 10 अंकों का मोबाइल नंबर दर्ज करें", "warn");
      return;
    }
    if (portalState.selectedShareIds.length === 0) {
      showToast("कृपया कम से कम एक लाभुक चुनें", "warn");
      return;
    }

    await saveSharedMobileBatch(digits, label().trim() || digits, [
      ...portalState.selectedShareIds,
    ]);
    const urlObj = new URL(window.location.href);
    urlObj.searchParams.delete("fb");
    urlObj.searchParams.set("api", fbDatabaseUrl());
    urlObj.searchParams.set("shareMobile", digits);
    const finalUrl = urlObj.toString();
    setGeneratedUrl(finalUrl);

    const copied = copyTextSafe(finalUrl);
    showToast(
      copied
        ? `मोबाइल नं. ${digits} के लिए ${portalState.selectedShareIds.length} लाभुकों का लिंक कॉपी हो गया!`
        : `मोबाइल नं. ${digits} के लिए शेयर बैच सेव हो गया`,
    );
  };

  return (
    <Show when={portalState.shareMobileModalOpen && isSuperMasterUser(portalState.auth)}>
      <div class="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/75 p-4 backdrop-blur-sm">
        <div class="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-stone-200 bg-sky-900 px-6 py-4 text-white">
            <div>
              <h3 class="flex items-center gap-1.5 text-base font-extrabold">
                <Smartphone size={16} class="shrink-0" aria-hidden="true" />
                <span>मोबाइल नंबर से चुने हुए लाभुक शेयर करें</span>
              </h3>
              <p class="text-xs text-sky-100">
                सामने वाला व्यक्ति केवल अपना 10 अंकों का मोबाइल नंबर डालकर यही चुने हुए लाभुक देख पाएगा
              </p>
            </div>
            <button
              type="button"
              aria-label="बंद करें"
              onClick={() => setPortalState("shareMobileModalOpen", false)}
              class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white hover:bg-white/25"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div class="flex-1 space-y-4 overflow-y-auto p-6">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for={mobId} class="mb-1 block text-xs font-extrabold text-stone-700">
                  प्राप्तकर्ता का 10 अंकों का मोबाइल नंबर *
                </label>
                <input
                  id={mobId}
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile()}
                  onInput={(e) => setMobile(e.currentTarget.value)}
                  placeholder="जैसे: 9876543210"
                  class="min-h-10 w-full rounded-xl border-2 border-sky-400 bg-white px-3 font-mono text-sm font-extrabold text-stone-900 focus:border-sky-700 focus:outline-none"
                />
              </div>
              <div>
                <label for={labelId} class="mb-1 block text-xs font-extrabold text-stone-700">
                  प्राप्तकर्ता का नाम / पद (वैकल्पिक)
                </label>
                <input
                  id={labelId}
                  type="text"
                  value={label()}
                  onInput={(e) => setLabel(e.currentTarget.value)}
                  placeholder="जैसे: पंचायत सचिव / मुखिया जी"
                  class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-900"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs">
              <span class="tabular-metrics font-extrabold text-sky-950">
                चयनित लाभुक: {portalState.selectedShareIds.length}
              </span>
              <div class="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectionIds(
                      "selectedShareIds",
                      filteredRecords().map((r) => r.id),
                    )
                  }
                  class="cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-sky-900 shadow-xs hover:bg-sky-100"
                >
                  सभी फ़िल्टर किए हुए चुनें
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionIds("selectedShareIds", [])}
                  class="cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 shadow-xs hover:bg-rose-50"
                >
                  सब हटाएं
                </button>
              </div>
            </div>

            <div class="max-h-60 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200 bg-stone-50 p-3">
              <Show
                when={visibleList().length > 0}
                fallback={
                  <div class="p-4 text-center text-xs font-bold text-stone-400">
                    कोई लाभुक नहीं मिला
                  </div>
                }
              >
                <For each={visibleList()}>
                  {(r) => {
                    const checked = () => selectedSet().has(r.id);
                    return (
                      <label
                        class={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          checked() ? "border-sky-400 bg-sky-50" : "border-stone-200 bg-white"
                        }`}
                      >
                        <div class="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked()}
                            onChange={() => toggleSelectionId("selectedShareIds", r.id)}
                            class="h-4 w-4 accent-sky-700"
                          />
                          <div class="min-w-0 truncate">
                            <span class="font-extrabold text-stone-900">{r.name || "-"}</span>
                            <span class="ml-1 font-mono text-[10px] text-stone-500">
                              ({r.regNo || r.id})
                            </span>
                            <div class="text-[11px] text-stone-600">
                              पिता/पति: {r.father || "-"} • {r.panchayat} • कोटि:{" "}
                              {r.category || "-"}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  }}
                </For>
              </Show>
            </div>

            <Show when={generatedUrl()}>
              <div class="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs">
                <div class="flex items-center gap-1.5 font-extrabold text-emerald-950">
                  <CircleCheck size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>सुरक्षित शेयर लिंक तैयार है (केवल इसी मोबाइल नंबर पर खुलेगा):</span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={generatedUrl()}
                  class="min-h-9 w-full rounded-xl border border-emerald-300 bg-white px-3 font-mono text-[11px] text-stone-800"
                />
              </div>
            </Show>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 bg-stone-50 px-6 py-3.5">
            <button
              type="button"
              onClick={() => setPortalState("shareMobileModalOpen", false)}
              class="min-h-10 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              बंद करें
            </button>
            <button
              type="button"
              onClick={() => void createAndCopy()}
              class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-sky-700 px-5 text-xs font-extrabold text-white shadow-sm hover:bg-sky-800"
            >
              <Share2 size={14} class="shrink-0" aria-hidden="true" />
              <span>लिंक बनाएं व कॉपी करें</span>
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}

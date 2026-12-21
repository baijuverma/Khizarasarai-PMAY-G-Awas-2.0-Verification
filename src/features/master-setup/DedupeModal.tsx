import { For, Show, createMemo, type JSX } from "solid-js";
import { CircleCheck, Eraser, X } from "lucide-solid";
import { portalState, runSafeDedupeCleanup, setPortalState } from "@shared/db";
import { analyzeDuplicates, isSuperMasterUser } from "@shared/lib";

export function DedupeModal(): JSX.Element {
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const report = createMemo(() =>
    portalState.dedupeModalOpen
      ? analyzeDuplicates(portalState.records)
      : { keepList: [], removeList: [] },
  );

  return (
    <Show when={portalState.dedupeModalOpen && isSuper()}>
      <div class="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/75 p-4 backdrop-blur-sm">
        <div class="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-stone-200 bg-rose-50 px-6 py-4">
            <div>
              <h3 class="flex items-center gap-1.5 text-base font-extrabold text-rose-950">
                <Eraser size={16} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span>अतिरिक्त / डुप्लिकेट रिकॉर्ड जांच</span>
              </h3>
              <p class="text-xs text-rose-800">
                कोई भी असली लाभुक नहीं हटेगा — केवल दोबारा बने डुप्लिकेट व डेमो रिकॉर्ड ही सुरक्षित मर्ज करके हटाए
                जाएंगे
              </p>
            </div>
            <button
              type="button"
              aria-label="बंद करें"
              onClick={() => setPortalState("dedupeModalOpen", false)}
              class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-sm font-bold text-stone-700 hover:bg-stone-200"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-6">
            <Show
              when={report().removeList.length > 0}
              fallback={
                <div class="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-xs font-extrabold text-emerald-900">
                  <CircleCheck size={16} class="shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    कोई डुप्लिकेट या अतिरिक्त रिकॉर्ड नहीं मिला! आपके सभी {portalState.records.length} लाभुक
                    बिल्कुल साफ़ हैं।
                  </span>
                </div>
              }
            >
              <div class="mb-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-950">
                नीचे दिए गए {report().removeList.length} डुप्लिकेट/अतिरिक्त रिकॉर्ड हटाए जाएंगे (उनका कोई भी
                सत्यापन या जॉब कार्ड पहले मूल रिकॉर्ड में सुरक्षित मर्ज हो जाएगा):
              </div>
              <div class="space-y-2">
                <For each={report().removeList}>
                  {(item, idx) => (
                    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs">
                      <div class="min-w-0">
                        <span class="font-extrabold text-stone-900">
                          {idx() + 1}. {item.record.name || "(बिना नाम)"}
                        </span>
                        <span class="ml-1.5 font-mono text-[11px] text-stone-500">
                          {item.record.regNo || item.record.id}
                        </span>
                        <div class="text-[11px] text-stone-600">
                          पिता/पति: {item.record.father || "-"} • {item.record.panchayat} (
                          {item.record.village || "-"}) • Key:{" "}
                          <span class="font-mono">{item.record._fbKey || item.record.id}</span>
                        </div>
                      </div>
                      <span class="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
                        {item.reason}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-6 py-3.5">
            <span class="tabular-metrics text-xs font-extrabold text-stone-700">
              कुल: {portalState.records.length} • साफ़ लाभुक: {report().keepList.length} • डुप्लिकेट/कचरा:{" "}
              {report().removeList.length}
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPortalState("dedupeModalOpen", false)}
                class="min-h-9 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-700 hover:bg-stone-100"
              >
                बंद करें
              </button>
              <Show when={report().removeList.length > 0}>
                <button
                  type="button"
                  onClick={() => void runSafeDedupeCleanup()}
                  class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-extrabold text-white hover:bg-rose-800"
                >
                  <Eraser size={13} class="shrink-0" aria-hidden="true" />
                  <span>
                    {report().removeList.length} डुप्लिकेट/कचरा हटाकर {report().keepList.length} रिकॉर्ड
                    रखें
                  </span>
                </button>
              </Show>
            </div>
          </div>
        </div>
      </div>
    </Show>
  );
}

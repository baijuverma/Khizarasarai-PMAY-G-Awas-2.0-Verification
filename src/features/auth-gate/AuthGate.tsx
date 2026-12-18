import { For, Show, createEffect, createSignal, createUniqueId, type JSX } from "solid-js";
import {
  ArrowRight,
  CircleAlert,
  Eye,
  House,
  LogIn,
  ShieldCheck,
  UserCheck,
} from "lucide-solid";
import {
  fbConnected,
  fbStatusText,
  portalState,
  prefillShareMobile,
  saveAuthSession,
  setPortalState,
} from "@shared/db";
import {
  DEFAULT_MASTER_PIN,
  DEFAULT_PUBLIC_PIN,
  DEFAULT_SAHAYAK_PIN,
  DEFAULT_SUPER_MASTER_PIN,
  showToast,
  type AuthTab,
} from "@shared/lib";

export function AuthGate(): JSX.Element {
  const selectId = createUniqueId();
  const pinId = createUniqueId();

  const [selectedSahayakId, setSelectedSahayakId] = createSignal(
    portalState.sahayaks[0]?.id ?? "s1",
  );
  const [pinInput, setPinInput] = createSignal("");
  const [errorMsg, setErrorMsg] = createSignal("");

  createEffect(() => {
    const prefill = prefillShareMobile();
    if (prefill && !pinInput()) {
      setPinInput(prefill);
    }
  });

  createEffect(() => {
    const current = selectedSahayakId();
    if (!portalState.sahayaks.some((s) => s.id === current) && portalState.sahayaks[0]) {
      setSelectedSahayakId(portalState.sahayaks[0].id);
    }
  });

  const switchTab = (tab: AuthTab) => {
    setPortalState("authTab", tab);
    setErrorMsg("");
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    setErrorMsg("");
    const enteredPin = pinInput().trim();
    const tab = portalState.authTab;

    if (tab === "master") {
      const superPin = String(portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN);
      const frontPin = String(portalState.masterPin || DEFAULT_MASTER_PIN);
      if (enteredPin !== superPin && enteredPin !== frontPin) {
        setErrorMsg("गलत मास्टर एडमिन PIN! कृपया सही PIN दर्ज करें।");
        return;
      }
      const isSuper = enteredPin === superPin;
      saveAuthSession({ role: "master", isSuper });
      setPinInput("");
      showToast(isSuper ? "सुपर मास्टर अथॉरिटी लॉगिन सफल" : "मास्टर एडमिन लॉगिन सफल");
      return;
    }

    if (tab === "public") {
      const pubPin = String(portalState.publicPin || DEFAULT_PUBLIC_PIN);
      const digitsOnly = enteredPin.replace(/\D/g, "");
      if (digitsOnly.length === 10) {
        const batch = portalState.sharedBatches[digitsOnly];
        if (!batch || !Array.isArray(batch.ids) || batch.ids.length === 0) {
          setErrorMsg("इस मोबाइल नंबर के साथ कोई लाभुक सूची शेयर नहीं की गई है।");
          return;
        }
        saveAuthSession({
          role: "shared_mobile",
          mobile: digitsOnly,
          label: batch.label,
          allowedIds: batch.ids,
        });
        setPinInput("");
        showToast(`मोबाइल नं. ${digitsOnly} के लिए शेयर किए गए ${batch.ids.length} लाभुक खुले`);
        return;
      }
      if (enteredPin !== pubPin) {
        setErrorMsg(
          "गलत पब्लिक PIN या मोबाइल नंबर! कृपया सही PIN या 10 अंकों का मोबाइल नं. दर्ज करें।",
        );
        return;
      }
      saveAuthSession({ role: "public" });
      setPinInput("");
      showToast("पब्लिक व्यू (Read-Only) लॉगिन सफल");
      return;
    }

    const sah = portalState.sahayaks.find((s) => s.id === selectedSahayakId());
    if (!sah) {
      setErrorMsg("कृपया सहायक चुनें।");
      return;
    }
    if (enteredPin !== String(sah.pin || DEFAULT_SAHAYAK_PIN)) {
      setErrorMsg(`${sah.name} का PIN गलत है। कृपया सही PIN दर्ज करें।`);
      return;
    }

    saveAuthSession({ role: "sahayak", sahayakId: sah.id, sahayakName: sah.name });
    setPinInput("");
    showToast(`स्वागत है, ${sah.name}`);
  };

  return (
    <div class="fixed inset-0 z-40 flex items-center justify-center bg-stone-900/80 p-4 backdrop-blur-sm">
      <div class="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
        <div class="bg-gradient-to-r from-emerald-900 to-emerald-800 px-6 py-5 text-white">
          <div class="flex items-center gap-3.5">
            <div
              aria-hidden="true"
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white shadow-inner"
            >
              <House size={22} strokeWidth={2.2} />
            </div>
            <div class="min-w-0">
              <h1 class="text-base font-extrabold leading-tight sm:text-lg">
                प्रधानमंत्री आवास योजना - ग्रामीण
              </h1>
              <p class="mt-0.5 text-xs font-medium text-emerald-100">
                प्रखंड: खिजरसराय • जिला: गया (बिहार)
              </p>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1.5 border-b border-stone-200 bg-stone-50 p-2">
          <button
            type="button"
            onClick={() => switchTab("sahayak")}
            class={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition ${
              portalState.authTab === "sahayak"
                ? "bg-emerald-800 text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-200/70"
            }`}
          >
            <UserCheck size={14} class="shrink-0" aria-hidden="true" />
            <span>सहायक</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("master")}
            class={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition ${
              portalState.authTab === "master"
                ? "bg-emerald-800 text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-200/70"
            }`}
          >
            <ShieldCheck size={14} class="shrink-0" aria-hidden="true" />
            <span>मास्टर</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("public")}
            class={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition ${
              portalState.authTab === "public"
                ? "bg-sky-700 text-white shadow-sm"
                : "text-stone-600 hover:bg-stone-200/70"
            }`}
          >
            <Eye size={14} class="shrink-0" aria-hidden="true" />
            <span>पब्लिक</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} class="space-y-4 p-6">
          <Show when={portalState.authTab === "sahayak"}>
            <div>
              <label for={selectId} class="mb-1.5 block text-xs font-extrabold text-stone-700">
                अपना नाम / सहायक चुनें *
              </label>
              <div class="flex h-11 items-center">
                <select
                  id={selectId}
                  value={selectedSahayakId()}
                  onChange={(e) => setSelectedSahayakId(e.currentTarget.value)}
                  required
                  class="h-11 w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-bold text-stone-900 focus:border-emerald-700 focus:outline-none"
                >
                  <For each={portalState.sahayaks}>
                    {(s) => (
                      <option value={s.id}>
                        {s.name}
                        {s.panchayats.length > 0 ? ` (${s.panchayats.join(", ")})` : ""}
                      </option>
                    )}
                  </For>
                </select>
              </div>
            </div>
          </Show>

          <Show when={portalState.authTab === "public"}>
            <div class="rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
              <div class="flex items-center gap-1.5 font-extrabold">
                <Eye size={14} class="shrink-0 text-sky-700" aria-hidden="true" />
                <span>पब्लिक व्यू / मोबाइल नंबर से शेयर सूची</span>
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-sky-800">
                पब्लिक व्यू PIN दर्ज करके पूरी सूची देखें,{" "}
                <strong>या अपना 10 अंकों का मोबाइल नंबर</strong> दर्ज करके केवल आपके साथ शेयर किए गए
                लाभुकों की सूची देखें।
              </p>
            </div>
          </Show>

          <div>
            <label for={pinId} class="mb-1.5 block text-xs font-extrabold text-stone-700">
              {portalState.authTab === "master"
                ? "मास्टर एडमिन PIN दर्ज करें *"
                : portalState.authTab === "public"
                  ? "पब्लिक PIN या 10 अंकों का मोबाइल नंबर दर्ज करें *"
                  : "सहायक PIN दर्ज करें *"}
            </label>
            <input
              id={pinId}
              type={portalState.authTab === "public" ? "text" : "password"}
              inputMode="numeric"
              autocomplete="off"
              value={pinInput()}
              onInput={(e) => setPinInput(e.currentTarget.value)}
              placeholder={
                portalState.authTab === "public" ? "PIN या 10 अंकों का मोबाइल नं." : "••••"
              }
              class="min-h-11 w-full rounded-xl border border-stone-300 bg-white px-4 text-center text-base font-extrabold tracking-widest text-stone-900 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <Show when={errorMsg()}>
            <div class="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-center text-xs font-bold text-rose-700">
              <CircleAlert size={14} class="shrink-0" aria-hidden="true" />
              <span>{errorMsg()}</span>
            </div>
          </Show>

          <button
            type="submit"
            class={`inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white shadow-sm transition ${
              portalState.authTab === "public"
                ? "bg-sky-700 hover:bg-sky-800"
                : "bg-emerald-800 hover:bg-emerald-900"
            }`}
          >
            <Show
              when={portalState.authTab === "public"}
              fallback={<LogIn size={15} class="shrink-0" aria-hidden="true" />}
            >
              <Eye size={15} class="shrink-0" aria-hidden="true" />
            </Show>
            <span>{portalState.authTab === "public" ? "पब्लिक व्यू लॉगिन करें" : "लॉगिन करें"}</span>
            <ArrowRight size={15} class="shrink-0" aria-hidden="true" />
          </button>

          <div class="flex items-center justify-center border-t border-stone-100 pt-3 text-[11px] font-semibold">
            <span
              class={`inline-flex items-center gap-1.5 ${
                fbConnected() ? "font-bold text-emerald-800" : "text-stone-500"
              }`}
            >
              <span
                aria-hidden="true"
                class={`h-2 w-2 rounded-full ${fbConnected() ? "bg-emerald-600" : "bg-stone-400"}`}
              />
              <span>{fbConnected() ? fbStatusText() : "Local Mode सक्रिय"}</span>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

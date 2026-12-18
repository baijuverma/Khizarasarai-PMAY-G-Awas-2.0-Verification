import { Show, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import {
  fbConnected,
  fbDatabaseUrl,
  fbStatusText,
  logoutPortal,
  portalState,
  setPortalState,
} from "@shared/db";
import {
  copyTextSafe,
  getLoggedInSahayak,
  isMasterUser,
  isReadOnlyUser,
  isSuperMasterUser,
  showToast,
  todayFormatted,
} from "@shared/lib";

export interface PortalHeaderProps {
  onPrintSanctionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportSanctionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onPrintRejectionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportRejectionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onPrintA4Report: () => void;
  onExportFullExcel: () => void;
  onExportAwaasCsv: (selectedOnly?: boolean) => void;
  onDownloadAwaasSample: () => void;
  onDownloadSampleCsv: () => void;
  onTriggerImportExcel: () => void;
  onTriggerJcIdExcel: () => void;
}

export function PortalHeader(props: PortalHeaderProps): JSX.Element {
  const [menuOpen, setMenuOpen] = createSignal(false);
  let menuRef: HTMLDivElement | undefined;

  onMount(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuOpen() && menuRef && !menuRef.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    onCleanup(() => document.removeEventListener("click", onDocClick));
  });

  const isMaster = () => isMasterUser(portalState.auth);
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const isReadOnly = () => isReadOnlyUser(portalState.auth);
  const loggedSah = () => getLoggedInSahayak(portalState.auth, portalState.sahayaks);
  const showActionTabs = () =>
    isMaster() ||
    (portalState.auth?.role === "sahayak" && Boolean(portalState.showSahayakActionTabs));

  const roleLabel = () => {
    if (isSuper()) return "👑 सुपर मास्टर अथॉरिटी";
    if (isMaster()) return "🛡️ मास्टर एडमिन";
    if (portalState.auth?.role === "shared_mobile") {
      return `📱 शेयर व्यू (${portalState.auth.mobile})`;
    }
    if (isReadOnly()) return "👁️ पब्लिक व्यू";
    return `👷 ${loggedSah()?.name ?? "सहायक"}`;
  };

  const copyLiveShareLink = () => {
    const urlObj = new URL(window.location.href);
    urlObj.searchParams.delete("shareMobile");
    urlObj.searchParams.set("fb", fbDatabaseUrl());
    copyTextSafe(urlObj.toString());
    showToast("📲 लाइव ऑटो-कनेक्ट लिंक कॉपी हो गया! इसे सहायक को भेजें।");
  };

  const runMenuAction = (fn: () => void) => {
    setMenuOpen(false);
    fn();
  };

  return (
    <header class="no-print z-30 border-b border-stone-200 bg-white/95 shadow-sm backdrop-blur md:sticky md:top-0">
      <div class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-900 text-xl text-white shadow-sm">
            🏠
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-sm font-extrabold text-stone-900 sm:text-base">
                प्रधानमंत्री आवास योजना - ग्रामीण सर्वे सत्यापन
              </h1>
              <Show when={isReadOnly()}>
                <span class="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-800">
                  {portalState.auth?.role === "shared_mobile"
                    ? `📱 केवल शेयर किए गए लाभुक (${(portalState.auth.allowedIds ?? []).length})`
                    : "👁️ केवल देखने हेतु (Read-Only)"}
                </span>
              </Show>
            </div>
            <p class="mt-0.5 text-[11px] font-semibold text-stone-500">
              प्रखंड: खिजरसराय • {portalState.sahayaks.length} सहायक •{" "}
              {portalState.masterPanchayats.length} पंचायत • {todayFormatted()}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 py-1 pl-3 pr-1.5 text-xs font-extrabold text-emerald-900">
            <span>{roleLabel()}</span>
            <button
              type="button"
              onClick={logoutPortal}
              class="min-h-8 cursor-pointer rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-rose-700 shadow-sm transition hover:bg-rose-50"
            >
              लॉगआउट
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isSuper()) setPortalState("firebaseModalOpen", true);
            }}
            title={isSuper() ? "Firebase सेटअप खोलें" : "Firebase लाइव सिंक स्टेटस"}
            class={`flex min-h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 text-xs font-bold text-stone-700 transition ${
              isSuper() ? "cursor-pointer hover:bg-stone-100" : "cursor-default"
            }`}
          >
            <span
              class={`h-2.5 w-2.5 rounded-full ${fbConnected() ? "bg-emerald-500" : "bg-amber-400"}`}
            />
            <span>{fbStatusText()}</span>
          </button>

          <Show when={isMaster()}>
            <button
              type="button"
              onClick={copyLiveShareLink}
              class="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100"
            >
              <span>📲</span>
              <span class="hidden sm:inline">लाइव लिंक शेयर</span>
            </button>
          </Show>

          <Show when={isSuper()}>
            <button
              type="button"
              onClick={() => setPortalState("setupModalOpen", true)}
              class="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 text-xs font-extrabold text-stone-800 shadow-sm transition hover:bg-stone-50"
            >
              <span>⚙️</span>
              <span>सहायक / पंचायत / PIN</span>
            </button>
          </Show>

          <Show when={showActionTabs()}>
            <div ref={menuRef} class="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                class="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-900 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-950"
              >
                <span>Excel / Print</span>
                <span class="text-[10px]">▼</span>
              </button>

              <Show when={menuOpen()}>
                <div class="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => props.onPrintSanctionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-extrabold text-amber-900 transition hover:bg-amber-50"
                  >
                    <span class="text-sm">📑</span>
                    <span>Awas Plus 2.0 स्वीकृति प्रपत्र PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => props.onExportSanctionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-extrabold text-emerald-950 transition hover:bg-emerald-50"
                  >
                    <span class="text-sm">📗</span>
                    <span>स्वीकृति प्रपत्र Excel (FORMATE.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => props.onPrintRejectionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-extrabold text-rose-900 transition hover:bg-rose-50"
                  >
                    <span class="text-sm">🚫</span>
                    <span>आवास अस्वीकृति प्रपत्र PDF (अयोग्य)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => props.onExportRejectionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-extrabold text-rose-950 transition hover:bg-rose-50"
                  >
                    <span class="text-sm">📕</span>
                    <span>अस्वीकृति प्रपत्र Excel (अयोग्य)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(props.onPrintA4Report)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-stone-800 transition hover:bg-stone-100"
                  >
                    <span class="text-sm">🖨️</span>
                    <span>A4 प्रिंट रिपोर्ट (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(props.onExportFullExcel)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
                  >
                    <span class="text-sm">📊</span>
                    <span>Excel रिपोर्ट डाउनलोड (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(() => props.onExportAwaasCsv(false))}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-sky-900 transition hover:bg-sky-50"
                  >
                    <span class="text-sm">📄</span>
                    <span>Awaas+ JSON CSV डाउनलोड</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => runMenuAction(props.onDownloadAwaasSample)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-cyan-900 transition hover:bg-cyan-50"
                  >
                    <span class="text-sm">📋</span>
                    <span>Awaas+ JSON CSV Sample</span>
                  </button>

                  <Show when={isSuper()}>
                    <div class="my-1 border-t border-stone-100" />
                    <button
                      type="button"
                      onClick={() => runMenuAction(props.onTriggerImportExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-indigo-900 transition hover:bg-indigo-50"
                    >
                      <span class="text-sm">📤</span>
                      <span>Excel / बैकअप फ़ाइल अपलोड (मर्ज)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runMenuAction(props.onTriggerJcIdExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-amber-900 transition hover:bg-amber-50"
                    >
                      <span class="text-sm">🆔</span>
                      <span>ID से जॉब कार्ड / Priority Excel अपलोड</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runMenuAction(props.onDownloadSampleCsv)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-stone-600 transition hover:bg-stone-100"
                    >
                      <span class="text-sm">📋</span>
                      <span>Sample Format CSV</span>
                    </button>
                  </Show>
                </div>
              </Show>
            </div>
          </Show>
        </div>
      </div>
    </header>
  );
}

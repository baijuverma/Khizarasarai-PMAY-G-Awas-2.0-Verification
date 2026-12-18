import { Show, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import {
  ChevronDown,
  Crown,
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  FileX2,
  House,
  KeyRound,
  LogOut,
  Printer,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
} from "lucide-solid";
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
  let menuTriggerRef: HTMLButtonElement | undefined;

  onMount(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuOpen() && menuRef && !menuRef.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (menuOpen() && e.key === "Escape") {
        e.preventDefault();
        setMenuOpen(false);
        menuTriggerRef?.focus();
      }
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onDocKeyDown);
    onCleanup(() => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onDocKeyDown);
    });
  });

  const isMaster = () => isMasterUser(portalState.auth);
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const isReadOnly = () => isReadOnlyUser(portalState.auth);
  const loggedSah = () => getLoggedInSahayak(portalState.auth, portalState.sahayaks);
  const showActionTabs = () =>
    isMaster() ||
    (portalState.auth?.role === "sahayak" && Boolean(portalState.showSahayakActionTabs));

  const roleLabel = () => {
    if (isSuper()) return "सुपर मास्टर अथॉरिटी";
    if (isMaster()) return "मास्टर एडमिन";
    if (portalState.auth?.role === "shared_mobile") {
      return `शेयर व्यू (${portalState.auth.mobile})`;
    }
    if (isReadOnly()) return "पब्लिक व्यू";
    return loggedSah()?.name ?? "सहायक";
  };

  const renderRoleIcon = (): JSX.Element => {
    if (isSuper()) return <Crown size={14} class="shrink-0 text-amber-600" aria-hidden="true" />;
    if (isMaster()) return <ShieldCheck size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />;
    if (portalState.auth?.role === "shared_mobile") {
      return <Smartphone size={14} class="shrink-0 text-sky-700" aria-hidden="true" />;
    }
    if (isReadOnly()) return <Eye size={14} class="shrink-0 text-stone-600" aria-hidden="true" />;
    return <UserCheck size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />;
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
    <header class="no-print z-30 border-b border-stone-200/90 bg-white/95 shadow-2xs backdrop-blur-md md:sticky md:top-0">
      <div class="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-900 text-white shadow-xs"
          >
            <House size={19} strokeWidth={2.2} />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-sm font-extrabold tracking-tight text-stone-900 sm:text-base">
                प्रधानमंत्री आवास योजना - ग्रामीण सर्वे सत्यापन
              </h1>
              <Show when={isReadOnly()}>
                <span class="whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                  {portalState.auth?.role === "shared_mobile"
                    ? `केवल शेयर किए गए लाभुक (${(portalState.auth.allowedIds ?? []).length})`
                    : "केवल देखने हेतु (Read-Only)"}
                </span>
              </Show>
            </div>
            <p class="tabular-metrics mt-0.5 truncate text-[11px] font-medium text-stone-500">
              प्रखंड: खिजरसराय • {portalState.sahayaks.length} सहायक •{" "}
              {portalState.masterPanchayats.length} पंचायत • {todayFormatted()}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {/* Status Cluster */}
          <button
            type="button"
            onClick={() => {
              if (isSuper()) setPortalState("firebaseModalOpen", true);
            }}
            title={isSuper() ? "Firebase सेटअप खोलें" : "Firebase लाइव सिंक स्टेटस"}
            class={`tabular-metrics inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-stone-50/80 px-2.5 text-xs font-semibold text-stone-700 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              isSuper() ? "cursor-pointer hover:border-stone-300 hover:bg-stone-100" : "cursor-default"
            }`}
          >
            <span
              aria-hidden="true"
              class={`h-2 w-2 shrink-0 rounded-full ${fbConnected() ? "bg-emerald-500" : "bg-amber-400"}`}
            />
            <span>{fbStatusText()}</span>
          </button>

          <span class="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 text-xs font-bold text-emerald-950">
            {renderRoleIcon()}
            <span>{roleLabel()}</span>
          </span>

          {/* Secondary Workspace Actions */}
          <Show when={isMaster()}>
            <button
              type="button"
              onClick={copyLiveShareLink}
              aria-label="लाइव लिंक शेयर"
              title="लाइव लिंक शेयर"
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Share2 size={14} class="shrink-0 text-stone-500" aria-hidden="true" />
              <span class="hidden sm:inline">लाइव लिंक शेयर</span>
            </button>
          </Show>

          <Show when={isSuper()}>
            <button
              type="button"
              onClick={() => setPortalState("setupModalOpen", true)}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-stone-700 shadow-2xs transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Settings size={14} class="shrink-0 text-stone-500" aria-hidden="true" />
              <span>सहायक / पंचायत / PIN</span>
            </button>
          </Show>

          {/* Primary Export & Print Menu */}
          <Show when={showActionTabs()}>
            <div ref={menuRef} class="relative">
              <button
                ref={menuTriggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen()}
                onClick={() => setMenuOpen((v) => !v)}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-900 px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <FileSpreadsheet size={14} class="shrink-0" aria-hidden="true" />
                <span>Excel / Print</span>
                <ChevronDown
                  size={13}
                  class={`shrink-0 transition-transform ${menuOpen() ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>

              <Show when={menuOpen()}>
                <div
                  role="menu"
                  aria-label="Excel और प्रिंट विकल्प"
                  class="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl ring-1 ring-stone-900/5"
                >
                  <div class="px-2.5 pb-1 pt-1.5 text-[10px] font-bold tracking-wide text-stone-400">
                    प्रपत्र (PDF व Excel)
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onPrintSanctionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileText size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Awas Plus 2.0 स्वीकृति प्रपत्र PDF</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportSanctionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileSpreadsheet size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>स्वीकृति प्रपत्र Excel (FORMATE.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onPrintRejectionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileX2 size={14} class="shrink-0 text-rose-700" aria-hidden="true" />
                    <span>आवास अस्वीकृति प्रपत्र PDF (अयोग्य)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportRejectionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileSpreadsheet size={14} class="shrink-0 text-rose-700" aria-hidden="true" />
                    <span>अस्वीकृति प्रपत्र Excel (अयोग्य)</span>
                  </button>

                  <div class="my-1 border-t border-stone-100" />
                  <div class="px-2.5 pb-1 pt-1 text-[10px] font-bold tracking-wide text-stone-400">
                    रिपोर्ट व Awaas+ CSV
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(props.onPrintA4Report)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <Printer size={14} class="shrink-0 text-stone-600" aria-hidden="true" />
                    <span>A4 प्रिंट रिपोर्ट (PDF)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(props.onExportFullExcel)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <Download size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Excel रिपोर्ट डाउनलोड (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportAwaasCsv(false))}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileCode size={14} class="shrink-0 text-sky-700" aria-hidden="true" />
                    <span>Awaas+ JSON CSV डाउनलोड</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(props.onDownloadAwaasSample)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <FileCode size={14} class="shrink-0 text-stone-500" aria-hidden="true" />
                    <span>Awaas+ JSON CSV Sample</span>
                  </button>

                  <Show when={isSuper()}>
                    <div class="my-1 border-t border-stone-100" />
                    <div class="px-2.5 pb-1 pt-1 text-[10px] font-bold tracking-wide text-stone-400">
                      डेटा अपलोड व सैंपल
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(props.onTriggerImportExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                    >
                      <Upload size={14} class="shrink-0 text-indigo-700" aria-hidden="true" />
                      <span>Excel / बैकअप फ़ाइल अपलोड (मर्ज)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(props.onTriggerJcIdExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-stone-700 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                    >
                      <KeyRound size={14} class="shrink-0 text-amber-700" aria-hidden="true" />
                      <span>ID से जॉब कार्ड / Priority Excel अपलोड</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(props.onDownloadSampleCsv)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-950 focus-visible:bg-stone-100 focus-visible:outline-none"
                    >
                      <FileSpreadsheet size={14} class="shrink-0 text-stone-400" aria-hidden="true" />
                      <span>Sample Format CSV</span>
                    </button>
                  </Show>
                </div>
              </Show>
            </div>
          </Show>

          {/* Separated Logout Button (Error Prevention) */}
          <span aria-hidden="true" class="hidden h-5 w-px bg-stone-200 sm:inline-block" />
          <button
            type="button"
            onClick={logoutPortal}
            class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            <LogOut size={13} class="shrink-0" aria-hidden="true" />
            <span>लॉगआउट</span>
          </button>
        </div>
      </div>
    </header>
  );
}

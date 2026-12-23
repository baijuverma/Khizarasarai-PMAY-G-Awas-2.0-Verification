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
  Landmark,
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
  onTriggerImportExcel: () => void;
  onTriggerJcIdExcel: () => void;
  onTriggerSanctionListExcel: () => void;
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
    if (isMaster())
      return <ShieldCheck size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />;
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
    showToast("लाइव ऑटो-कनेक्ट लिंक कॉपी हो गया! इसे सहायक को भेजें।");
  };

  const runMenuAction = (fn: () => void) => {
    setMenuOpen(false);
    fn();
  };

  return (
    <header class="no-print relative z-30 border-b border-stone-200/90 bg-white/95 shadow-2xs backdrop-blur-md md:sticky md:top-0">
      <div class="mx-auto flex w-full max-w-7xl flex-col gap-2.5 px-3 py-2.5 sm:px-6">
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

        <div class="flex w-full flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-2">
          {/* Status Cluster */}
          <button
            type="button"
            onClick={() => {
              if (isSuper()) setPortalState("firebaseModalOpen", true);
            }}
            title={isSuper() ? "Firebase सेटअप खोलें" : "Firebase लाइव सिंक स्टेटस"}
            class={`tabular-metrics inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3 text-xs font-extrabold shadow-2xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              fbConnected()
                ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                : "border-amber-300 bg-amber-50/70 text-amber-950"
            } ${isSuper() ? "cursor-pointer hover:brightness-95" : "cursor-default"}`}
          >
            <span
              aria-hidden="true"
              class={`h-2.5 w-2.5 shrink-0 rounded-full ${fbConnected() ? "bg-emerald-500" : "bg-amber-500"}`}
            />
            <span>{fbStatusText()}</span>
          </button>

          <span class="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-emerald-400 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-950 shadow-2xs">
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
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-950 shadow-2xs transition hover:border-sky-400 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              <Share2 size={14} class="shrink-0 text-sky-700" aria-hidden="true" />
              <span class="hidden sm:inline">लाइव लिंक शेयर</span>
            </button>
          </Show>

          <Show when={isSuper()}>
            <button
              type="button"
              onClick={() => setPortalState("setupModalOpen", true)}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-indigo-300 bg-indigo-50 px-3 text-xs font-extrabold text-indigo-950 shadow-2xs transition hover:border-indigo-400 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
            >
              <Settings size={14} class="shrink-0 text-indigo-700" aria-hidden="true" />
              <span>सहायक / पंचायत / PIN</span>
            </button>
          </Show>

          {/* Primary Export & Print Menu */}
          <Show when={showActionTabs()}>
            <div ref={menuRef} class="sm:relative">
              <button
                ref={menuTriggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen()}
                onClick={() => setMenuOpen((v) => !v)}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-emerald-950 bg-emerald-900 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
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
                  class="absolute inset-x-3 top-full z-50 mt-1 origin-top rounded-2xl border-2 border-stone-200 bg-white p-1.5 shadow-xl ring-1 ring-stone-900/5 sm:inset-x-auto sm:right-0 sm:mt-2 sm:w-72 sm:origin-top-right"
                >
                  <div class="px-2.5 pb-1 pt-1.5 text-[10px] font-extrabold tracking-wide text-stone-400">
                    प्रपत्र (PDF व Excel)
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onPrintSanctionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-amber-900 transition hover:bg-amber-50 focus-visible:bg-amber-50 focus-visible:outline-none"
                  >
                    <FileText size={14} class="shrink-0 text-amber-700" aria-hidden="true" />
                    <span>Awas Plus 2.0 स्वीकृति प्रपत्र PDF</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportSanctionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-emerald-950 transition hover:bg-emerald-50 focus-visible:bg-emerald-50 focus-visible:outline-none"
                  >
                    <FileSpreadsheet
                      size={14}
                      class="shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <span>स्वीकृति प्रपत्र Excel (FORMATE.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onPrintRejectionProforma())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-rose-900 transition hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:outline-none"
                  >
                    <FileX2 size={14} class="shrink-0 text-rose-700" aria-hidden="true" />
                    <span>आवास अस्वीकृति प्रपत्र PDF (अयोग्य)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportRejectionExcel())}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-rose-950 transition hover:bg-rose-50 focus-visible:bg-rose-50 focus-visible:outline-none"
                  >
                    <FileSpreadsheet size={14} class="shrink-0 text-rose-700" aria-hidden="true" />
                    <span>अस्वीकृति प्रपत्र Excel (अयोग्य)</span>
                  </button>

                  <div class="my-1 border-t border-stone-100" />
                  <div class="px-2.5 pb-1 pt-1 text-[10px] font-extrabold tracking-wide text-stone-400">
                    रिपोर्ट व Awaas+ JSON / CSV
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(props.onPrintA4Report)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-stone-800 transition hover:bg-stone-100 focus-visible:bg-stone-100 focus-visible:outline-none"
                  >
                    <Printer size={14} class="shrink-0 text-stone-600" aria-hidden="true" />
                    <span>A4 प्रिंट रिपोर्ट (PDF)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(props.onExportFullExcel)}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-50 focus-visible:bg-emerald-50 focus-visible:outline-none"
                  >
                    <Download size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>Excel रिपोर्ट डाउनलोड (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    title="चयनित लाभुकों का डेटा 2-शीट Awaas+ JSON Excel टेम्पलेट (फ़ॉर्मूला सहित) में डाउनलोड करें"
                    onClick={() => runMenuAction(() => props.onExportAwaasCsv(true))}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-teal-950 transition hover:bg-teal-50 focus-visible:bg-teal-50 focus-visible:outline-none"
                  >
                    <FileSpreadsheet size={14} class="shrink-0 text-teal-700" aria-hidden="true" />
                    <span>चयनित Awaas+ JSON Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => props.onExportAwaasCsv(false))}
                    class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-sky-900 transition hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-none"
                  >
                    <FileCode size={14} class="shrink-0 text-sky-700" aria-hidden="true" />
                    <span>Awaas+ JSON CSV डाउनलोड</span>
                  </button>

                  <Show when={isSuper()}>
                    <div class="my-1 border-t border-stone-100" />
                    <div class="px-2.5 pb-1 pt-1 text-[10px] font-extrabold tracking-wide text-stone-400">
                      डेटा अपलोड
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(props.onTriggerImportExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-indigo-900 transition hover:bg-indigo-50 focus-visible:bg-indigo-50 focus-visible:outline-none"
                    >
                      <Upload size={14} class="shrink-0 text-indigo-700" aria-hidden="true" />
                      <span>Excel / बैकअप फ़ाइल अपलोड (मर्ज)</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(props.onTriggerJcIdExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-amber-900 transition hover:bg-amber-50 focus-visible:bg-amber-50 focus-visible:outline-none"
                    >
                      <KeyRound size={14} class="shrink-0 text-amber-700" aria-hidden="true" />
                      <span>ID से जॉब कार्ड / Priority Excel अपलोड</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      title="Excel लिस्ट से मिलान करके लाभुकों को 'जिला से स्वीकृत' में अपडेट करें"
                      onClick={() => runMenuAction(props.onTriggerSanctionListExcel)}
                      class="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-50 focus-visible:bg-emerald-50 focus-visible:outline-none"
                    >
                      <Landmark size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
                      <span>हाउस स्वीकृति Excel अपलोड (जिला से स्वीकृत)</span>
                    </button>
                  </Show>
                </div>
              </Show>
            </div>
          </Show>

          {/* Logout Action */}
          <button
            type="button"
            onClick={logoutPortal}
            class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-rose-300 bg-rose-50 px-3 text-xs font-extrabold text-rose-800 shadow-2xs transition hover:border-rose-600 hover:bg-rose-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            <LogOut size={13} class="shrink-0" aria-hidden="true" />
            <span>लॉगआउट</span>
          </button>
        </div>
      </div>
    </header>
  );
}

import { Show, Suspense, createMemo, lazy, onCleanup, onMount, type JSX } from "solid-js";
import {
  CircleCheck,
  CirclePause,
  Clock,
  Landmark,
  LayoutDashboard,
  Send,
  Table2,
} from "lucide-solid";
import { AuthGate } from "@features/auth-gate";
import { DashboardView, SyncStatusBanner } from "@features/dashboard";
import { PortalFilters } from "@features/portal-filters";
import { PortalHeader } from "@features/portal-header";
import { pdfGenerating } from "@features/sanction-proforma/pdf-state";
import {
  bootstrapPortal,
  portalMetrics,
  portalState,
  printHtml,
  setPortalState,
  warmSummaryCache,
} from "@shared/db";
import type { BeneficiaryRecord, MainTab } from "@shared/lib";
import { ToastContainer } from "@shared/ui";

const LazyBeneficiaryListsView = lazy(() =>
  import("@features/beneficiary-lists/BeneficiaryListsView").then((m) => ({
    default: m.BeneficiaryListsView,
  })),
);
const LazyJobCardTableView = lazy(() =>
  import("@features/job-card-table/JobCardTableView").then((m) => ({
    default: m.JobCardTableView,
  })),
);
const LazyMasterSetupModal = lazy(() =>
  import("@features/master-setup/MasterSetupModal").then((m) => ({
    default: m.MasterSetupModal,
  })),
);
const LazyFirebaseSetupModal = lazy(() =>
  import("@features/master-setup/FirebaseSetupModal").then((m) => ({
    default: m.FirebaseSetupModal,
  })),
);
const LazyDedupeModal = lazy(() =>
  import("@features/master-setup/DedupeModal").then((m) => ({
    default: m.DedupeModal,
  })),
);
const LazyShareMobileModal = lazy(() =>
  import("@features/master-setup/ShareMobileModal").then((m) => ({
    default: m.ShareMobileModal,
  })),
);
const LazySanctionDetailsModal = lazy(() =>
  import("@features/sanction-proforma/SanctionDetailsModal").then((m) => ({
    default: m.SanctionDetailsModal,
  })),
);

const loadPrint = () => import("@features/sanction-proforma/print-generators");
const loadExcel = () => import("@features/excel-tools/excel-operations");

export default function HomePage(): JSX.Element {
  let importExcelRef: HTMLInputElement | undefined;
  let jcIdExcelRef: HTMLInputElement | undefined;
  let jcDirRef: HTMLInputElement | undefined;

  bootstrapPortal();

  onMount(() => {
    // Prefetch only lightweight tab JS chunks during idle time; heavy PDF WASM & XLSX stay strictly on-demand
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const prefetchTabs = () => {
      if (!portalState.auth) return;
      void import("@features/beneficiary-lists/BeneficiaryListsView");
      void import("@features/job-card-table/JobCardTableView");
    };
    if (typeof w.requestIdleCallback === "function") {
      const idleId = w.requestIdleCallback(prefetchTabs, { timeout: 1500 });
      onCleanup(() => w.cancelIdleCallback?.(idleId));
    } else {
      const timer = window.setTimeout(prefetchTabs, 900);
      onCleanup(() => window.clearTimeout(timer));
    }
  });

  const tabCounts = createMemo(() => {
    if (portalState.records.length === 0) {
      const warm = warmSummaryCache();
      if (warm) return warm.tabCounts;
    }
    return portalMetrics().tabCounts;
  });

  const tabClass = (tab: MainTab) => {
    const active = portalState.activeTab === tab;
    if (!active) return "text-stone-600 hover:bg-stone-100/90 hover:text-stone-900";
    if (tab === "drda") return "bg-purple-800 text-white shadow-xs";
    if (tab === "hold") return "bg-orange-700 text-white shadow-xs";
    if (tab === "sanctioned") return "bg-emerald-800 text-white shadow-xs";
    return "bg-emerald-900 text-white shadow-xs";
  };

  const tabBadgeClass = (tab: MainTab) =>
    portalState.activeTab === tab
      ? "bg-white/20 text-white"
      : "bg-stone-100 text-stone-700";

  const runPrintSanction = (
    rec: BeneficiaryRecord | null,
    onlyNew?: boolean,
    selectedOnly?: boolean,
  ) => void loadPrint().then((m) => m.printAwasSanctionProforma(rec, onlyNew, selectedOnly));

  const runPrintRejection = (onlyNew?: boolean, selectedOnly?: boolean) =>
    void loadPrint().then((m) => m.printAwasRejectionProforma(onlyNew, selectedOnly));

  const runPrintA4 = () => void loadPrint().then((m) => m.printA4Report());

  const runPrintThreePage = (recId: string) =>
    void loadPrint().then((m) => m.printThreePageDrdaForm(recId));

  return (
    <>
      <ToastContainer />

      <Show when={portalState.auth} fallback={<AuthGate />}>
        <div class="flex min-h-svh flex-col overflow-x-clip">
          <PortalHeader
            onPrintSanctionProforma={(opts) =>
              runPrintSanction(null, Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onExportSanctionExcel={(opts) =>
              void loadExcel().then((m) =>
                m.exportSanctionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly)),
              )
            }
            onPrintRejectionProforma={(opts) =>
              runPrintRejection(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onExportRejectionExcel={(opts) =>
              void loadExcel().then((m) =>
                m.exportRejectionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly)),
              )
            }
            onPrintA4Report={runPrintA4}
            onExportFullExcel={() => void loadExcel().then((m) => m.exportExcelReport())}
            onExportAwaasCsv={(selOnly) =>
              void loadExcel().then((m) => m.exportAwaasJsonCsv(Boolean(selOnly)))
            }
            onDownloadAwaasSample={() =>
              void loadExcel().then((m) => m.downloadAwaasJsonSampleCsv())
            }
            onDownloadSampleCsv={() => void loadExcel().then((m) => m.downloadSampleCsv())}
            onTriggerImportExcel={() => importExcelRef?.click()}
            onTriggerJcIdExcel={() => jcIdExcelRef?.click()}
          />

          <main class="no-print mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-6 sm:py-6">
            <SyncStatusBanner onTriggerImportExcel={() => importExcelRef?.click()} />

            <PortalFilters
              pdfBusy={pdfGenerating()}
              onPrintSanctionProforma={(opts) =>
                runPrintSanction(null, Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportSanctionExcel={(opts) =>
                void loadExcel().then((m) =>
                  m.exportSanctionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly)),
                )
              }
              onPrintRejectionProforma={(opts) =>
                runPrintRejection(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportRejectionExcel={(opts) =>
                void loadExcel().then((m) =>
                  m.exportRejectionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly)),
                )
              }
              onExportFullExcel={() => void loadExcel().then((m) => m.exportExcelReport())}
              onExportAwaasCsv={(selOnly) =>
                void loadExcel().then((m) => m.exportAwaasJsonCsv(Boolean(selOnly)))
              }
            />

            <nav
              aria-label="मुख्य सूची टैब"
              class="grid grid-cols-2 gap-1.5 rounded-2xl border border-stone-200/90 bg-white p-1.5 shadow-xs sm:grid-cols-4 lg:flex lg:flex-nowrap lg:items-stretch lg:gap-1"
            >
              <button
                type="button"
                aria-current={portalState.activeTab === "dashboard" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "dashboard")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("dashboard")}`}
              >
                <LayoutDashboard size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>डैशबोर्ड</span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "pending" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "pending")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("pending")}`}
              >
                <Clock size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>लंबित सूची</span>
                <span
                  class={`tabular-metrics whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tabBadgeClass("pending")}`}
                >
                  {tabCounts().pending}
                </span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "verified" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "verified")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("verified")}`}
              >
                <CircleCheck size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>सत्यापित सूची</span>
                <span
                  class={`tabular-metrics whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tabBadgeClass("verified")}`}
                >
                  {tabCounts().verified}
                </span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "hold" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "hold")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("hold")}`}
              >
                <CirclePause size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>Hold / रोका गया</span>
                <span
                  class={`tabular-metrics whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tabBadgeClass("hold")}`}
                >
                  {tabCounts().hold}
                </span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "drda" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "drda")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-700 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("drda")}`}
              >
                <Send size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>Sent to DRDA</span>
                <span
                  class={`tabular-metrics whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tabBadgeClass("drda")}`}
                >
                  {tabCounts().drda}
                </span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "sanctioned" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "sanctioned")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("sanctioned")}`}
              >
                <Landmark size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>जिला से स्वीकृत</span>
                <span
                  class={`tabular-metrics whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tabBadgeClass("sanctioned")}`}
                >
                  {tabCounts().sanctioned}
                </span>
              </button>
              <button
                type="button"
                aria-current={portalState.activeTab === "jctable" ? "page" : undefined}
                onClick={() => setPortalState("activeTab", "jctable")}
                class={`col-span-2 flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:col-span-2 lg:col-span-1 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("jctable")}`}
              >
                <Table2 size={14} class="shrink-0 opacity-85" aria-hidden="true" />
                <span>जॉब कार्ड टेबल</span>
              </button>
            </nav>

            <Show when={portalState.activeTab === "dashboard"}>
              <DashboardView />
            </Show>

            <Show
              when={
                portalState.activeTab === "pending" ||
                portalState.activeTab === "verified" ||
                portalState.activeTab === "hold" ||
                portalState.activeTab === "drda" ||
                portalState.activeTab === "sanctioned"
              }
            >
              <Suspense>
                <LazyBeneficiaryListsView
                  pdfBusy={pdfGenerating()}
                  onPrintThreePageForm={runPrintThreePage}
                />
              </Suspense>
            </Show>

            <Show when={portalState.activeTab === "jctable"}>
              <Suspense>
                <LazyJobCardTableView onTriggerJcDirectory={() => jcDirRef?.click()} />
              </Suspense>
            </Show>
          </main>
        </div>

        <input
          ref={importExcelRef}
          type="file"
          accept=".xlsx,.xls,.csv,.json,.html,.htm"
          class="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void loadExcel().then((m) => m.handleExcelImportFile(file));
          }}
        />
        <input
          ref={jcIdExcelRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          class="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void loadExcel().then((m) => m.handleJobCardIdExcelFile(file));
          }}
        />
        <input
          ref={jcDirRef}
          type="file"
          accept=".html,.htm,.xlsx,.xls,.csv"
          class="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void loadExcel().then((m) => m.handleJobCardDirectoryFile(file));
          }}
        />

        <Show when={portalState.setupModalOpen}>
          <Suspense>
            <LazyMasterSetupModal />
          </Suspense>
        </Show>
        <Show when={portalState.firebaseModalOpen}>
          <Suspense>
            <LazyFirebaseSetupModal />
          </Suspense>
        </Show>
        <Show when={portalState.dedupeModalOpen}>
          <Suspense>
            <LazyDedupeModal />
          </Suspense>
        </Show>
        <Show when={portalState.sanctionModal.open}>
          <Suspense>
            <LazySanctionDetailsModal
              onPrintSingleSanction={(rec) => runPrintSanction(rec, false, false)}
            />
          </Suspense>
        </Show>
        <Show when={portalState.shareMobileModalOpen}>
          <Suspense>
            <LazyShareMobileModal />
          </Suspense>
        </Show>

        <Show when={portalState.syncOverlay.open}>
          <div class="no-print fixed inset-0 z-[70] flex items-center justify-center bg-stone-900/70 p-4 backdrop-blur-sm">
            <div class="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-2xl">
              <div class="text-3xl">☁️</div>
              <h3 class="mt-2 text-sm font-extrabold text-stone-900">
                {portalState.syncOverlay.title || "Firebase Live सिंक जारी है..."}
              </h3>
              <p class="mt-1 text-xs text-stone-500">
                {portalState.syncOverlay.sub || "कृपया पेज बंद न करें"}
              </p>
              <div class="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  class="h-full rounded-full bg-emerald-700 transition-all duration-200"
                  style={{ width: `${portalState.syncOverlay.percent}%` }}
                />
              </div>
              <div class="tabular-metrics mt-2 text-xs font-extrabold text-emerald-800">
                {portalState.syncOverlay.percent}%
              </div>
            </div>
          </div>
        </Show>

        <div id="print-report-container" class="hidden print:block" innerHTML={printHtml()} />
      </Show>
    </>
  );
}

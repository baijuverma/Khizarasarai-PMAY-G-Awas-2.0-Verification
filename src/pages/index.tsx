import { Show, Suspense, lazy, onCleanup, onMount, type JSX } from "solid-js";
import { CloudUpload } from "lucide-solid";
import { AuthGate } from "@features/auth-gate";
import { DashboardNavCards, DashboardView, SyncStatusBanner } from "@features/dashboard";
import { PortalFilters } from "@features/portal-filters";
import { PortalHeader } from "@features/portal-header";
import { remandBatchProgress, remandPdfGenerating } from "@features/ineligible-remand/pdf-state";
import {
  includeBdoSig,
  includeSahayakSig,
  regBatchProgress,
  regPdfGenerating,
  setIncludeBdoSig,
  setIncludeSahayakSig,
} from "@features/registration-form/pdf-state";
import { pdfGenerating } from "@features/sanction-proforma/pdf-state";
import { bootstrapPortal, portalState, printHtml } from "@shared/db";
import type { BeneficiaryRecord } from "@shared/lib";
import { ToastContainer } from "@shared/ui";

const LazyBeneficiaryListsView = lazy(() =>
  import("@features/beneficiary-lists/BeneficiaryListsView").then((m) => ({
    default: m.BeneficiaryListsView,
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
const loadRegForm = () => import("@features/registration-form/api");
const loadRemandForm = () => import("@features/ineligible-remand/api");
const loadExcel = () => import("@features/excel-tools/excel-operations");

export default function HomePage(): JSX.Element {
  let importExcelRef: HTMLInputElement | undefined;
  let jcIdExcelRef: HTMLInputElement | undefined;
  let sanctionListExcelRef: HTMLInputElement | undefined;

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
    };
    if (typeof w.requestIdleCallback === "function") {
      const idleId = w.requestIdleCallback(prefetchTabs, { timeout: 1500 });
      onCleanup(() => w.cancelIdleCallback?.(idleId));
    } else {
      const timer = window.setTimeout(prefetchTabs, 900);
      onCleanup(() => window.clearTimeout(timer));
    }
  });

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

  const runPrintSanctionedRegForm = (recId: string) =>
    void loadRegForm().then((m) => m.generateThreePageRegistrationPdf(recId));
  const runBatchSanctionedRegForm = (recIds: string[]) =>
    void loadRegForm().then((m) => m.generateSeparateRegistrationPdfs(recIds));
  const runDownloadIneligibleRemand = (recId: string) =>
    void loadRemandForm().then((m) => m.generateIneligibleRemandPdf(recId));
  const runBatchIneligibleRemand = (recIds: string[]) =>
    void loadRemandForm().then((m) => m.generateBatchIneligibleRemandPdfs(recIds));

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
              void loadExcel().then((m) =>
                selOnly ? m.exportSelectedAwaasJsonExcel() : m.exportAwaasJsonCsv(false),
              )
            }
            onTriggerImportExcel={() => importExcelRef?.click()}
            onTriggerJcIdExcel={() => jcIdExcelRef?.click()}
            onTriggerSanctionListExcel={() => sanctionListExcelRef?.click()}
          />

          <main class="no-print mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-6 sm:py-6">
            <SyncStatusBanner onTriggerImportExcel={() => importExcelRef?.click()} />

            <PortalFilters
              pdfBusy={pdfGenerating()}
              remandPdfBusy={remandPdfGenerating()}
              onPrintSanctionProforma={(opts) =>
                runPrintSanction(null, Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportSanctionExcel={(opts) =>
                void loadExcel().then((m) =>
                  m.exportSanctionProformaExcel(
                    Boolean(opts?.onlyNew),
                    Boolean(opts?.selectedOnly),
                  ),
                )
              }
              onPrintRejectionProforma={(opts) =>
                runPrintRejection(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportRejectionExcel={(opts) =>
                void loadExcel().then((m) =>
                  m.exportRejectionProformaExcel(
                    Boolean(opts?.onlyNew),
                    Boolean(opts?.selectedOnly),
                  ),
                )
              }
              onDownloadBatchIneligibleRemand={() =>
                runBatchIneligibleRemand(portalState.selectedRejectionIds)
              }
              onExportFullExcel={() => void loadExcel().then((m) => m.exportExcelReport())}
              onExportAwaasCsv={(selOnly) =>
                void loadExcel().then((m) =>
                  selOnly ? m.exportSelectedAwaasJsonExcel() : m.exportAwaasJsonCsv(false),
                )
              }
            />

            <DashboardNavCards />

            <Show when={portalState.activeTab === "dashboard"}>
              <DashboardView />
            </Show>

            <Show
              when={
                portalState.activeTab === "pending" ||
                portalState.activeTab === "verified" ||
                portalState.activeTab === "noKhata" ||
                portalState.activeTab === "hold" ||
                portalState.activeTab === "drda" ||
                portalState.activeTab === "sanctioned"
              }
            >
              <Suspense>
                <LazyBeneficiaryListsView
                  pdfBusy={pdfGenerating()}
                  regPdfBusy={regPdfGenerating()}
                  regBatchProgress={regBatchProgress()}
                  regSahayakSigEnabled={includeSahayakSig()}
                  regBdoSigEnabled={includeBdoSig()}
                  onToggleRegSahayakSig={() => setIncludeSahayakSig((v) => !v)}
                  onToggleRegBdoSig={() => setIncludeBdoSig((v) => !v)}
                  remandPdfBusy={remandPdfGenerating()}
                  remandBatchProgress={remandBatchProgress()}
                  onPrintThreePageForm={runPrintThreePage}
                  onPrintSanctionedRegForm={runPrintSanctionedRegForm}
                  onPrintBatchSanctionedRegForm={runBatchSanctionedRegForm}
                  onDownloadIneligibleRemand={runDownloadIneligibleRemand}
                  onDownloadBatchIneligibleRemand={runBatchIneligibleRemand}
                  onTriggerSanctionListExcel={() => sanctionListExcelRef?.click()}
                />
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
          ref={sanctionListExcelRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          class="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void loadExcel().then((m) => m.handleHouseSanctionExcelFile(file));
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
              <div
                aria-hidden="true"
                class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"
              >
                <CloudUpload size={26} />
              </div>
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

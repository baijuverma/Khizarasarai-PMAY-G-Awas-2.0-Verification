import { Show, createMemo, onCleanup, onMount, type JSX } from "solid-js";
import { AuthGate } from "@features/auth-gate";
import { BeneficiaryListsView } from "@features/beneficiary-lists";
import { DashboardView, SyncStatusBanner } from "@features/dashboard";
import {
  downloadAwaasJsonSampleCsv,
  downloadSampleCsv,
  exportAwaasJsonCsv,
  exportExcelReport,
  exportRejectionProformaExcel,
  exportSanctionProformaExcel,
  handleExcelImportFile,
  handleJobCardDirectoryFile,
  handleJobCardIdExcelFile,
} from "@features/excel-tools";
import { JobCardTableView } from "@features/job-card-table";
import {
  DedupeModal,
  FirebaseSetupModal,
  MasterSetupModal,
  ShareMobileModal,
} from "@features/master-setup";
import { PortalFilters } from "@features/portal-filters";
import { PortalHeader } from "@features/portal-header";
import {
  SanctionDetailsModal,
  pdfGenerating,
  preloadPdfEngine,
  printA4Report,
  printAwasRejectionProforma,
  printAwasSanctionProforma,
  printThreePageDrdaForm,
} from "@features/sanction-proforma";
import {
  bootstrapPortal,
  filteredRecords,
  portalState,
  printHtml,
  setPortalState,
} from "@shared/db";
import type { MainTab } from "@shared/lib";
import { ToastContainer } from "@shared/ui";

export default function HomePage(): JSX.Element {
  let importExcelRef: HTMLInputElement | undefined;
  let jcIdExcelRef: HTMLInputElement | undefined;
  let jcDirRef: HTMLInputElement | undefined;

  bootstrapPortal();

  onMount(() => {
    const warmTimer = window.setTimeout(() => {
      void preloadPdfEngine();
    }, 1200);
    onCleanup(() => window.clearTimeout(warmTimer));
  });

  const tabCounts = createMemo(() => {
    const list = filteredRecords();
    let pending = 0;
    let verified = 0;
    let hold = 0;
    let drda = 0;
    let sanctioned = 0;

    for (const r of list) {
      if (r.districtSanctioned) sanctioned++;
      if (r.sentToDrda) {
        drda++;
      } else if (r.holdFromDrda) {
        hold++;
      } else if (r.status === "pending") {
        pending++;
      } else {
        verified++;
      }
    }
    return { pending, verified, hold, drda, sanctioned };
  });

  const tabClass = (tab: MainTab) => {
    const active = portalState.activeTab === tab;
    if (!active) return "text-stone-700 hover:bg-stone-100";
    if (tab === "drda") return "bg-purple-800 text-white shadow-sm";
    if (tab === "hold") return "bg-orange-700 text-white shadow-sm";
    if (tab === "sanctioned") return "bg-emerald-800 text-white shadow-sm";
    return "bg-emerald-900 text-white shadow-sm";
  };

  return (
    <>
      <ToastContainer />

      <Show when={portalState.auth} fallback={<AuthGate />}>
        <div class="flex min-h-svh flex-col overflow-x-clip">
          <PortalHeader
            onPrintSanctionProforma={(opts) =>
              printAwasSanctionProforma(null, Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onExportSanctionExcel={(opts) =>
              exportSanctionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onPrintRejectionProforma={(opts) =>
              printAwasRejectionProforma(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onExportRejectionExcel={(opts) =>
              exportRejectionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
            }
            onPrintA4Report={printA4Report}
            onExportFullExcel={exportExcelReport}
            onExportAwaasCsv={(selOnly) => exportAwaasJsonCsv(Boolean(selOnly))}
            onDownloadAwaasSample={downloadAwaasJsonSampleCsv}
            onDownloadSampleCsv={downloadSampleCsv}
            onTriggerImportExcel={() => importExcelRef?.click()}
            onTriggerJcIdExcel={() => jcIdExcelRef?.click()}
          />

          <main class="no-print mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-6 sm:py-6">
            <SyncStatusBanner onTriggerImportExcel={() => importExcelRef?.click()} />

            <PortalFilters
              pdfBusy={pdfGenerating()}
              onPrintSanctionProforma={(opts) =>
                printAwasSanctionProforma(null, Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportSanctionExcel={(opts) =>
                exportSanctionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onPrintRejectionProforma={(opts) =>
                printAwasRejectionProforma(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportRejectionExcel={(opts) =>
                exportRejectionProformaExcel(Boolean(opts?.onlyNew), Boolean(opts?.selectedOnly))
              }
              onExportFullExcel={exportExcelReport}
              onExportAwaasCsv={(selOnly) => exportAwaasJsonCsv(Boolean(selOnly))}
              onDownloadAwaasSample={downloadAwaasJsonSampleCsv}
            />

            <nav class="grid grid-cols-2 gap-1.5 rounded-3xl border border-stone-200 bg-white p-2 shadow-sm sm:grid-cols-4 lg:flex lg:flex-nowrap lg:items-stretch lg:gap-1">
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "dashboard")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("dashboard")}`}
              >
                <span>📊</span>
                <span>डैशबोर्ड</span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "pending")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("pending")}`}
              >
                <span>⏳</span>
                <span>लंबित सूची</span>
                <span class="tabular-metrics rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                  {tabCounts().pending}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "verified")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("verified")}`}
              >
                <span>✅</span>
                <span>सत्यापित सूची</span>
                <span class="tabular-metrics rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                  {tabCounts().verified}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "hold")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("hold")}`}
              >
                <span>⏸</span>
                <span>Hold / रोका गया</span>
                <span class="tabular-metrics rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-extrabold text-orange-900">
                  {tabCounts().hold}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "drda")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("drda")}`}
              >
                <span>📤</span>
                <span>Sent to DRDA</span>
                <span class="tabular-metrics rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-extrabold text-purple-900">
                  {tabCounts().drda}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "sanctioned")}
                class={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition lg:flex-1 lg:px-2 xl:px-3 ${tabClass("sanctioned")}`}
              >
                <span>🏛️</span>
                <span>जिला से स्वीकृत</span>
                <span class="tabular-metrics rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900">
                  {tabCounts().sanctioned}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("activeTab", "jctable")}
                class={`col-span-2 flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 text-xs font-extrabold transition sm:col-span-2 lg:col-span-1 lg:flex-1 lg:px-2 xl:px-3 ${tabClass("jctable")}`}
              >
                <span>📋</span>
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
              <BeneficiaryListsView
                pdfBusy={pdfGenerating()}
                onPrintThreePageForm={printThreePageDrdaForm}
              />
            </Show>

            <Show when={portalState.activeTab === "jctable"}>
              <JobCardTableView onTriggerJcDirectory={() => jcDirRef?.click()} />
            </Show>
          </main>
        </div>

        <input
          ref={importExcelRef}
          type="file"
          accept=".xlsx,.xls,.csv,.json,.html,.htm"
          class="hidden"
          onChange={(e) => {
            void handleExcelImportFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={jcIdExcelRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          class="hidden"
          onChange={(e) => {
            void handleJobCardIdExcelFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={jcDirRef}
          type="file"
          accept=".html,.htm,.xlsx,.xls,.csv"
          class="hidden"
          onChange={(e) => {
            void handleJobCardDirectoryFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />

        <MasterSetupModal />
        <FirebaseSetupModal />
        <DedupeModal />
        <SanctionDetailsModal
          onPrintSingleSanction={(rec) => printAwasSanctionProforma(rec, false, false)}
        />
        <ShareMobileModal />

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

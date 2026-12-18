import {
  Index,
  Show,
  createMemo,
  createSignal,
  createUniqueId,
  type JSX,
} from "solid-js";
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  FileX2,
  Filter,
  LoaderCircle,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
} from "lucide-solid";
import {
  fbRecordsLoading,
  filterFacets,
  filteredRecords,
  portalMetrics,
  portalState,
  resetFilters,
  setPortalState,
  warmSummaryCache,
} from "@shared/db";
import {
  VBGRAMG_PORTAL_URL,
  getLoggedInSahayak,
  hasActualJobCard,
  isMasterUser,
  isSuperMasterUser,
  type PortalFilters as PortalFiltersType,
} from "@shared/lib";

export interface PortalFiltersProps {
  pdfBusy?: boolean;
  onPrintSanctionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportSanctionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onPrintRejectionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportRejectionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportFullExcel: () => void;
  onExportAwaasCsv: (selectedOnly?: boolean) => void;
}

type FilterTone = "indigo" | "sky" | "teal" | "emerald" | "amber";

const FILTER_TONE_STYLES: Record<
  FilterTone,
  { label: string; idle: string; active: string }
> = {
  indigo: {
    label: "text-indigo-900",
    idle: "border-indigo-300 bg-indigo-50/45 text-indigo-950 hover:border-indigo-400 focus:border-indigo-700 focus:ring-indigo-600/15",
    active:
      "border-indigo-600 bg-indigo-100/80 text-indigo-950 ring-2 ring-indigo-500/20 focus:border-indigo-700 focus:ring-indigo-600/25",
  },
  sky: {
    label: "text-sky-900",
    idle: "border-sky-300 bg-sky-50/45 text-sky-950 hover:border-sky-400 focus:border-sky-700 focus:ring-sky-600/15",
    active:
      "border-sky-600 bg-sky-100/80 text-sky-950 ring-2 ring-sky-500/20 focus:border-sky-700 focus:ring-sky-600/25",
  },
  teal: {
    label: "text-teal-900",
    idle: "border-teal-300 bg-teal-50/45 text-teal-950 hover:border-teal-400 focus:border-teal-700 focus:ring-teal-600/15",
    active:
      "border-teal-600 bg-teal-100/80 text-teal-950 ring-2 ring-teal-500/20 focus:border-teal-700 focus:ring-teal-600/25",
  },
  emerald: {
    label: "text-emerald-900",
    idle: "border-emerald-400 bg-emerald-50/55 text-emerald-950 hover:border-emerald-500 focus:border-emerald-700 focus:ring-emerald-600/15",
    active:
      "border-emerald-600 bg-emerald-100/80 text-emerald-950 ring-2 ring-emerald-500/25 focus:border-emerald-700 focus:ring-emerald-600/25",
  },
  amber: {
    label: "text-amber-900",
    idle: "border-amber-300 bg-amber-50/45 text-amber-950 hover:border-amber-400 focus:border-amber-700 focus:ring-amber-600/15",
    active:
      "border-amber-600 bg-amber-100/80 text-amber-950 ring-2 ring-amber-500/20 focus:border-amber-700 focus:ring-amber-600/25",
  },
};

const filterLabelClass = (tone: FilterTone) =>
  `mb-1 block truncate text-[11px] font-extrabold ${FILTER_TONE_STYLES[tone].label}`;

const filterSelectClass = (tone: FilterTone, active: boolean) =>
  `h-10 w-full cursor-pointer rounded-xl border-2 px-3 text-xs font-extrabold shadow-2xs transition focus:ring-3 focus:outline-none disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-500 ${
    active ? FILTER_TONE_STYLES[tone].active : FILTER_TONE_STYLES[tone].idle
  }`;

export function PortalFilters(props: PortalFiltersProps): JSX.Element {
  const sahId = createUniqueId();
  const gpId = createUniqueId();
  const vilId = createUniqueId();
  const catId = createUniqueId();
  const jcId = createUniqueId();
  const [toolsExpanded, setToolsExpanded] = createSignal(false);

  const loggedSah = createMemo(() =>
    getLoggedInSahayak(portalState.auth, portalState.sahayaks),
  );
  const isMaster = createMemo(() => isMasterUser(portalState.auth));
  const isSuper = createMemo(() => isSuperMasterUser(portalState.auth));
  const showActionTabs = createMemo(
    () =>
      isMaster() ||
      (portalState.auth?.role === "sahayak" && Boolean(portalState.showSahayakActionTabs)),
  );

  const warm = () => (portalState.records.length === 0 ? warmSummaryCache() : null);

  const panchayatOptions = createMemo(() => warm()?.facets.panchayats ?? filterFacets().panchayats);
  const villageOptions = createMemo(() => warm()?.facets.villages ?? filterFacets().villages);
  const categoryOptions = createMemo(() => warm()?.facets.categories ?? filterFacets().categories);
  const jcFilterStats = createMemo(() => warm()?.facets.jcStats ?? filterFacets().jcStats);

  const actionCounts = createMemo(() => {
    const w = warm();
    if (w) {
      return {
        selSanction: 0,
        newSanction: w.newExportCounts.newSanction,
        selRejection: 0,
        newRejection: w.newExportCounts.newRejection,
        selAwaasJson: 0,
        selUnique: 0,
      };
    }

    const { newSanction, newRejection } = portalMetrics().newExportCounts;
    const hasSelections =
      portalState.selectedSanctionIds.length > 0 ||
      portalState.selectedRejectionIds.length > 0 ||
      portalState.editingTableRows.length > 0;

    if (!hasSelections) {
      return {
        selSanction: 0,
        newSanction,
        selRejection: 0,
        newRejection,
        selAwaasJson: 0,
        selUnique: 0,
      };
    }

    const list = filteredRecords();
    const selS = new Set(portalState.selectedSanctionIds);
    const selR = new Set(portalState.selectedRejectionIds);
    const selT = new Set(portalState.editingTableRows);
    let selSanction = 0;
    let selRejection = 0;
    let selAwaasJson = 0;
    let selUnique = 0;

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const matchSanction = r.status === "eligible" && selS.has(r.id);
      const matchRejection = r.status === "ineligible" && selR.has(r.id);
      const matchAwaas = (selS.has(r.id) || selT.has(r.id)) && hasActualJobCard(r.jobCard);
      if (matchSanction) selSanction++;
      else if (matchRejection) selRejection++;
      if (matchAwaas) selAwaasJson++;
      if (matchSanction || matchRejection || matchAwaas) selUnique++;
    }
    return { selSanction, newSanction, selRejection, newRejection, selAwaasJson, selUnique };
  });

  const hasActiveFilter = createMemo(
    () =>
      (!loggedSah() && portalState.filters.sahayak !== "ALL") ||
      portalState.filters.panchayat !== "ALL" ||
      portalState.filters.village !== "ALL" ||
      portalState.filters.category !== "ALL" ||
      portalState.filters.jobCard !== "ALL" ||
      Boolean(portalState.filters.search),
  );

  const updateFilter = <K extends keyof PortalFiltersType>(key: K, value: PortalFiltersType[K]) => {
    setPortalState("filters", key, value);
    setPortalState("pages", {
      pending: 1,
      verified: 1,
      hold: 1,
      drda: 1,
      sanctioned: 1,
      jctable: 1,
    });
  };

  return (
    <section class="no-print space-y-3 rounded-2xl border-2 border-stone-200/90 bg-white p-3.5 shadow-sm sm:p-4">
      {/* Filter Header & Tools Row */}
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex min-w-0 items-center gap-2">
          <Filter size={15} class="shrink-0 text-emerald-700" aria-hidden="true" />
          <h2 class="truncate text-xs font-extrabold text-stone-800 sm:text-sm">
            लाभुक फ़िल्टर व प्रपत्र टूल्स
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span class="tabular-metrics inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-indigo-200 bg-indigo-50/75 px-3 text-xs font-extrabold text-indigo-950 shadow-2xs">
            <Show
              when={fbRecordsLoading() && portalState.records.length === 0 && !warmSummaryCache()}
              fallback={`कुल प्रदर्शित: ${warm()?.tabCounts.total ?? filteredRecords().length}`}
            >
              <LoaderCircle size={13} class="shrink-0 animate-spin text-indigo-700" aria-hidden="true" />
              <span>सूची लोड हो रही है...</span>
            </Show>
          </span>
          <Show when={hasActiveFilter()}>
            <button
              type="button"
              onClick={resetFilters}
              class="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-rose-300 bg-rose-50 px-3 text-xs font-extrabold text-rose-700 shadow-2xs transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              <RotateCcw size={13} class="shrink-0" aria-hidden="true" />
              <span>फ़िल्टर हटाएं</span>
            </button>
          </Show>
          <Show when={showActionTabs()}>
            <button
              type="button"
              onClick={() => setToolsExpanded((v) => !v)}
              aria-expanded={toolsExpanded()}
              class={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-3.5 text-xs font-extrabold shadow-2xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                toolsExpanded()
                  ? "border-emerald-800 bg-emerald-700 text-white hover:bg-emerald-800"
                  : "border-emerald-400 bg-emerald-50 text-emerald-950 hover:border-emerald-500 hover:bg-emerald-100"
              }`}
            >
              <SlidersHorizontal
                size={14}
                class={`shrink-0 ${toolsExpanded() ? "text-emerald-100" : "text-emerald-700"}`}
                aria-hidden="true"
              />
              <span>प्रपत्र व टूल्स</span>
              <Show when={actionCounts().selUnique > 0}>
                <span
                  class={`tabular-metrics rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    toolsExpanded()
                      ? "bg-white text-emerald-900"
                      : "bg-emerald-700 text-white"
                  }`}
                >
                  {actionCounts().selUnique}
                </span>
              </Show>
              {toolsExpanded() ? (
                <ChevronUp
                  size={14}
                  class="shrink-0 opacity-90"
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  size={14}
                  class="shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              )}
            </button>
          </Show>
        </div>
      </div>

      {/* 5 Balanced Dropdown Filters */}
      <div class="grid grid-cols-1 gap-2.5 border-t border-stone-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
        <div class="min-w-0">
          <label for={sahId} class={filterLabelClass("indigo")}>
            सहायक
          </label>
          <div class="flex h-10 items-center">
            <select
              id={sahId}
              disabled={Boolean(loggedSah())}
              value={loggedSah() ? loggedSah()!.id : portalState.filters.sahayak}
              onChange={(e) => updateFilter("sahayak", e.currentTarget.value)}
              class={filterSelectClass("indigo", !loggedSah() && portalState.filters.sahayak !== "ALL")}
            >
              <Show
                when={!loggedSah()}
                fallback={<option value={loggedSah()!.id}>{loggedSah()!.name}</option>}
              >
                <option value="ALL" selected={portalState.filters.sahayak === "ALL"}>
                  सभी सहायक ({portalState.sahayaks.length})
                </option>
                <Index each={portalState.sahayaks}>
                  {(s) => (
                    <option value={s().id} selected={portalState.filters.sahayak === s().id}>
                      {s().name}
                    </option>
                  )}
                </Index>
              </Show>
            </select>
          </div>
        </div>

        <div class="min-w-0">
          <label for={gpId} class={filterLabelClass("sky")}>
            पंचायत
          </label>
          <div class="flex h-10 items-center">
            <select
              id={gpId}
              value={portalState.filters.panchayat}
              onChange={(e) => updateFilter("panchayat", e.currentTarget.value)}
              class={filterSelectClass("sky", portalState.filters.panchayat !== "ALL")}
            >
              <option value="ALL" selected={portalState.filters.panchayat === "ALL"}>
                सभी पंचायतें ({panchayatOptions().total})
              </option>
              <Index each={panchayatOptions().items}>
                {(item) => (
                  <option
                    value={item().code}
                    selected={portalState.filters.panchayat === item().code}
                  >
                    {item().label}
                  </option>
                )}
              </Index>
            </select>
          </div>
        </div>

        <div class="min-w-0">
          <label for={vilId} class={filterLabelClass("teal")}>
            ग्राम / वार्ड (Village)
          </label>
          <div class="flex h-10 items-center">
            <select
              id={vilId}
              value={portalState.filters.village}
              onChange={(e) => updateFilter("village", e.currentTarget.value)}
              class={filterSelectClass("teal", portalState.filters.village !== "ALL")}
            >
              <option value="ALL" selected={portalState.filters.village === "ALL"}>
                सभी गाँव / वार्ड ({villageOptions().total})
              </option>
              <Index each={villageOptions().items}>
                {(item) => (
                  <option
                    value={item().label}
                    selected={portalState.filters.village === item().label}
                  >
                    {item().label} ({item().count})
                  </option>
                )}
              </Index>
            </select>
          </div>
        </div>

        <div class="min-w-0">
          <label for={catId} class={filterLabelClass("emerald")}>
            कोटि (Category)
          </label>
          <div class="flex h-10 items-center">
            <select
              id={catId}
              value={portalState.filters.category}
              onChange={(e) => updateFilter("category", e.currentTarget.value)}
              class={filterSelectClass("emerald", portalState.filters.category !== "ALL")}
            >
              <option value="ALL" selected={portalState.filters.category === "ALL"}>
                सभी कोटि ({categoryOptions().total})
              </option>
              <Show when={categoryOptions().showScSt}>
                <option value="SC_ST" selected={portalState.filters.category === "SC_ST"}>
                  SC / ST एक साथ ({categoryOptions().scStTotal})
                </option>
              </Show>
              <Index each={categoryOptions().items}>
                {(item) => (
                  <option
                    value={item().value}
                    selected={portalState.filters.category === item().value}
                  >
                    {item().label}
                  </option>
                )}
              </Index>
            </select>
          </div>
        </div>

        <div class="min-w-0 sm:col-span-2 lg:col-span-1">
          <label for={jcId} class={filterLabelClass("amber")}>
            जॉब कार्ड / एंट्री फ़िल्टर
          </label>
          <div class="flex h-10 items-center">
            <select
              id={jcId}
              value={portalState.filters.jobCard}
              onChange={(e) => updateFilter("jobCard", e.currentTarget.value)}
              class={filterSelectClass("amber", portalState.filters.jobCard !== "ALL")}
            >
              <option value="ALL">सभी लाभुक ({jcFilterStats().total})</option>
              <option value="WITH_JC">जॉब कार्ड अपडेट हुआ ({jcFilterStats().withJc})</option>
              <option value="WITHOUT_JC">जॉब कार्ड अपडेट नहीं हुआ ({jcFilterStats().withoutJc})</option>
              <option value="INVALID_JC">गलत ग्राम/पंचायत कोड ({jcFilterStats().invalidJc})</option>
              <Show when={jcFilterStats().greenCount > 0}>
                <option value="STATUS_GREEN">Green Status ({jcFilterStats().greenCount})</option>
              </Show>
              <Show when={jcFilterStats().redCount > 0}>
                <option value="STATUS_RED">Red Status ({jcFilterStats().redCount})</option>
              </Show>
            </select>
          </div>
        </div>
      </div>

      {/* Organized 3-Group Action Toolbar (Progressively Disclosed) */}
      <Show when={showActionTabs() && toolsExpanded()}>
        <div class="grid grid-cols-1 gap-3 border-t border-stone-100 pt-3 xl:grid-cols-3">
          {/* Group 1: Sanction Proforma */}
          <div class="min-w-0 rounded-2xl border-2 border-emerald-200 bg-emerald-50/45 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-extrabold text-emerald-950">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" />
                <span class="truncate">स्वीकृति प्रपत्र (Sanction)</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-extrabold text-emerald-800">
                चयनित: {actionCounts().selSanction} • नया: {actionCounts().newSanction}
              </span>
            </div>
            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-emerald-800 bg-emerald-700 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">
                  {props.pdfBusy ? "PDF बन रहा..." : `चयनित PDF (${actionCounts().selSanction})`}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-amber-700 bg-amber-600 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-amber-600 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">नया PDF ({actionCounts().newSanction})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-amber-500 bg-amber-400 px-1.5 text-[11px] font-extrabold text-stone-950 shadow-xs transition hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-amber-500 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={12} class="shrink-0 text-stone-900" aria-hidden="true" />
                <span class="truncate">संपूर्ण PDF</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-emerald-500 bg-white px-1.5 text-[11px] font-extrabold text-emerald-950 shadow-2xs transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <FileSpreadsheet size={12} class="shrink-0 text-emerald-700" aria-hidden="true" />
                <span class="truncate">चयनित Excel ({actionCounts().selSanction})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-teal-800 bg-teal-700 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <FileSpreadsheet size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">नया Excel ({actionCounts().newSanction})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-amber-400 bg-amber-50 px-1.5 text-[11px] font-extrabold text-amber-950 shadow-2xs transition hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-600"
              >
                <FileSpreadsheet size={12} class="shrink-0 text-amber-700" aria-hidden="true" />
                <span class="truncate">संपूर्ण Excel</span>
              </button>
            </div>
          </div>

          {/* Group 2: Rejection Proforma */}
          <div class="min-w-0 rounded-2xl border-2 border-rose-200 bg-rose-50/45 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-extrabold text-rose-950">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600" />
                <span class="truncate">अस्वीकृति / अयोग्य (Rejection)</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-extrabold text-rose-800">
                चयनित: {actionCounts().selRejection} • नया: {actionCounts().newRejection}
              </span>
            </div>
            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-rose-900 bg-rose-800 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-rose-900 focus-visible:outline-2 focus-visible:outline-rose-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">चयनित PDF ({actionCounts().selRejection})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-pink-800 bg-pink-700 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-pink-800 focus-visible:outline-2 focus-visible:outline-pink-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">नया PDF ({actionCounts().newRejection})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-rose-700 bg-rose-600 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">संपूर्ण PDF</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-rose-400 bg-white px-1.5 text-[11px] font-extrabold text-rose-950 shadow-2xs transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <FileSpreadsheet size={12} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span class="truncate">चयनित Excel ({actionCounts().selRejection})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-pink-400 bg-pink-50 px-1.5 text-[11px] font-extrabold text-pink-950 shadow-2xs transition hover:bg-pink-100 focus-visible:outline-2 focus-visible:outline-pink-600"
              >
                <FileSpreadsheet size={12} class="shrink-0 text-pink-700" aria-hidden="true" />
                <span class="truncate">नया Excel ({actionCounts().newRejection})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-rose-300 bg-rose-50/80 px-1.5 text-[11px] font-extrabold text-rose-950 shadow-2xs transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <FileSpreadsheet size={12} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span class="truncate">संपूर्ण Excel</span>
              </button>
            </div>
          </div>

          {/* Group 3: General Export, Awaas+ & Share */}
          <div class="min-w-0 rounded-2xl border-2 border-sky-200 bg-sky-50/45 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-extrabold text-sky-950">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-600" />
                <span class="truncate">Excel, Awaas+ व शेयर टूल्स</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-extrabold text-sky-800">
                चयनित JSON: {actionCounts().selAwaasJson}
              </span>
            </div>
            <div class={`grid gap-1.5 ${isSuper() ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
              <button
                type="button"
                onClick={() => props.onExportAwaasCsv(true)}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-sky-800 bg-sky-700 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-sky-700"
              >
                <FileCode size={12} class="shrink-0" aria-hidden="true" />
                <span class="whitespace-nowrap">चयनित JSON ({actionCounts().selAwaasJson})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportAwaasCsv(false)}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border-2 border-sky-400 bg-white px-1.5 text-[11px] font-extrabold text-sky-950 shadow-2xs transition hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-700"
              >
                <FileCode size={12} class="shrink-0 text-sky-700" aria-hidden="true" />
                <span class="truncate">Awaas+ CSV</span>
              </button>
              <button
                type="button"
                onClick={props.onExportFullExcel}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-emerald-900 bg-emerald-800 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <Download size={12} class="shrink-0" aria-hidden="true" />
                <span class="truncate">Excel (.xlsx)</span>
              </button>
              <Show when={isSuper()}>
                <button
                  type="button"
                  onClick={() => setPortalState("shareMobileModalOpen", true)}
                  class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-indigo-800 bg-indigo-700 px-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-indigo-700"
                >
                  <Smartphone size={12} class="shrink-0" aria-hidden="true" />
                  <span class="truncate">मोबाइल शेयर</span>
                </button>
              </Show>
              <a
                href={VBGRAMG_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                class={`inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border-2 border-indigo-300 bg-indigo-50 px-1.5 text-[11px] font-extrabold text-indigo-950 shadow-2xs transition hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                  isSuper() ? "col-span-2 sm:col-span-2" : ""
                }`}
              >
                <ExternalLink size={12} class="shrink-0 text-indigo-700" aria-hidden="true" />
                <span class="truncate">VB-G RAM G</span>
              </a>
            </div>
          </div>
        </div>
      </Show>
    </section>
  );
}

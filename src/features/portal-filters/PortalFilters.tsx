import {
  For,
  Index,
  Show,
  createMemo,
  createSignal,
  createUniqueId,
  onCleanup,
  onMount,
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
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  X,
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
  type MainTab,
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

const filterLabelClass = (active: boolean) =>
  `mb-1 block truncate text-[11px] font-bold transition-colors ${
    active ? "text-emerald-800" : "text-stone-500"
  }`;

const filterSelectClass = (active: boolean) =>
  `h-10 w-full cursor-pointer rounded-xl border px-3 text-xs transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/10 focus:outline-none disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-500 ${
    active
      ? "border-emerald-600 bg-emerald-50/50 font-bold text-emerald-950 ring-1 ring-emerald-600/20"
      : "border-stone-300 bg-white font-semibold text-stone-800 hover:border-stone-400"
  }`;

export function PortalFilters(props: PortalFiltersProps): JSX.Element {
  const sahId = createUniqueId();
  const gpId = createUniqueId();
  const vilId = createUniqueId();
  const catId = createUniqueId();
  const jcId = createUniqueId();
  const searchId = createUniqueId();
  const [toolsExpanded, setToolsExpanded] = createSignal(false);
  let searchInputRef: HTMLInputElement | undefined;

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

  const searchTabCounts = createMemo(() => warm()?.tabCounts ?? portalMetrics().tabCounts);

  const searchJumpTabs: Array<{ key: MainTab; label: string; count: () => number }> = [
    { key: "pending", label: "⏳ लंबित", count: () => searchTabCounts().pending },
    { key: "verified", label: "✅ सत्यापित", count: () => searchTabCounts().verified },
    { key: "hold", label: "⏸ Hold", count: () => searchTabCounts().hold },
    { key: "drda", label: "📤 DRDA", count: () => searchTabCounts().drda },
    { key: "sanctioned", label: "🏛️ स्वीकृत", count: () => searchTabCounts().sanctioned },
    { key: "jctable", label: "📋 जॉब कार्ड", count: () => searchTabCounts().total },
  ];

  onMount(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (!portalState.auth) return;
      if (
        portalState.firebaseModalOpen ||
        portalState.setupModalOpen ||
        portalState.dedupeModalOpen ||
        portalState.shareMobileModalOpen ||
        portalState.sanctionModal.open ||
        portalState.syncOverlay.open
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const targetEl = e.target as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) => {
        if (!el) return false;
        const tag = el.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
      };

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }

      if (isEditable(activeEl) || isEditable(targetEl)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }

      if (e.key.length === 1 && !/\s/.test(e.key) && searchInputRef) {
        searchInputRef.focus();
        const len = searchInputRef.value.length;
        searchInputRef.setSelectionRange(len, len);
      }
    };

    window.addEventListener("keydown", onGlobalKeyDown, true);
    onCleanup(() => window.removeEventListener("keydown", onGlobalKeyDown, true));
  });

  return (
    <section class="no-print space-y-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-xs sm:p-4">
      {/* Universal Auto-Search Row */}
      <div class="flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
        <div class="min-w-0 flex-1">
          <div class="mb-1 flex items-center justify-between gap-2">
            <label
              for={searchId}
              class="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-bold text-stone-700"
            >
              <Search size={12} class="shrink-0 text-emerald-700" aria-hidden="true" />
              <span class="truncate">
                लाभुक त्वरित खोज (Beneficiary Auto-Search — कहीं से कुछ भी लिखें)
              </span>
            </label>
            <span class="hidden shrink-0 text-[10px] font-medium text-stone-400 sm:inline">
              शॉर्टकट: पेज पर कहीं भी टाइप करें या{" "}
              <kbd class="rounded border border-stone-200 bg-stone-100 px-1 py-0.5 font-mono text-stone-600">
                /
              </kbd>
            </span>
          </div>
          <div class="relative flex h-10 items-center">
            <Search
              size={15}
              aria-hidden="true"
              class="pointer-events-none absolute left-3 text-stone-400"
            />
            <input
              ref={searchInputRef}
              id={searchId}
              type="text"
              autocomplete="off"
              value={portalState.filters.search}
              onInput={(e) => updateFilter("search", e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && portalState.filters.search) {
                  e.preventDefault();
                  updateFilter("search", "");
                }
              }}
              placeholder="नाम, पिता/पति का नाम, BH ID, जॉब कार्ड, गाँव, पंचायत, मोबाइल, आधार या रिमार्क्स लिखें..."
              class="h-10 w-full rounded-xl border border-stone-300 bg-stone-50/60 pl-9 pr-9 text-xs font-semibold text-stone-900 placeholder:font-normal placeholder:text-stone-400 transition hover:border-stone-400 focus:border-emerald-700 focus:bg-white focus:ring-3 focus:ring-emerald-700/10 focus:outline-none"
            />
            <Show when={portalState.filters.search}>
              <button
                type="button"
                aria-label="खोज साफ करें"
                onClick={() => {
                  updateFilter("search", "");
                  searchInputRef?.focus();
                }}
                class="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-200/80 hover:text-stone-800 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </Show>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 lg:shrink-0">
          <span class="tabular-metrics inline-flex h-10 items-center whitespace-nowrap rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs font-bold text-stone-700">
            {fbRecordsLoading() && portalState.records.length === 0 && !warmSummaryCache()
              ? "⏳ सूची लोड हो रही है..."
              : `कुल प्रदर्शित: ${warm()?.tabCounts.total ?? filteredRecords().length}`}
          </span>
          <Show when={hasActiveFilter()}>
            <button
              type="button"
              onClick={resetFilters}
              class="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-200 bg-rose-50/80 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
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
              class={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                toolsExpanded()
                  ? "border-emerald-700 bg-emerald-50 text-emerald-950"
                  : "border-stone-300 bg-white text-stone-800 hover:border-stone-400 hover:bg-stone-50"
              }`}
            >
              <SlidersHorizontal size={14} class="shrink-0 text-emerald-700" aria-hidden="true" />
              <span>प्रपत्र व टूल्स</span>
              <Show when={actionCounts().selUnique > 0}>
                <span class="tabular-metrics rounded-full bg-emerald-800 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {actionCounts().selUnique}
                </span>
              </Show>
              {toolsExpanded() ? (
                <ChevronUp size={14} class="shrink-0 text-stone-500" aria-hidden="true" />
              ) : (
                <ChevronDown size={14} class="shrink-0 text-stone-500" aria-hidden="true" />
              )}
            </button>
          </Show>
        </div>
      </div>

      {/* Live Search Cross-Tab Match Strip */}
      <Show when={portalState.filters.search.trim().length > 0}>
        <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3 py-2 text-[11px]">
          <span class="font-bold text-emerald-900">खोज मिलान टैब:</span>
          <For each={searchJumpTabs}>
            {(item) => {
              const cnt = () => item.count();
              const active = () => portalState.activeTab === item.key;
              return (
                <button
                  type="button"
                  onClick={() => setPortalState("activeTab", item.key)}
                  class={`tabular-metrics inline-flex min-h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                    active()
                      ? "bg-emerald-800 text-white shadow-2xs"
                      : cnt() > 0
                        ? "border border-stone-200 bg-white text-stone-800 hover:border-emerald-300 hover:bg-emerald-50"
                        : "border border-stone-200/70 bg-stone-50 text-stone-400 hover:text-stone-600"
                  }`}
                >
                  <span>{item.label}</span>
                  <span>({cnt()})</span>
                </button>
              );
            }}
          </For>
        </div>
      </Show>

      {/* 5 Balanced Dropdown Filters */}
      <div class="grid grid-cols-1 gap-2.5 border-t border-stone-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
        <div class="min-w-0">
          <label
            for={sahId}
            class={filterLabelClass(!loggedSah() && portalState.filters.sahayak !== "ALL")}
          >
            सहायक
          </label>
          <div class="flex h-10 items-center">
            <select
              id={sahId}
              disabled={Boolean(loggedSah())}
              value={loggedSah() ? loggedSah()!.id : portalState.filters.sahayak}
              onChange={(e) => updateFilter("sahayak", e.currentTarget.value)}
              class={filterSelectClass(!loggedSah() && portalState.filters.sahayak !== "ALL")}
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
          <label for={gpId} class={filterLabelClass(portalState.filters.panchayat !== "ALL")}>
            पंचायत
          </label>
          <div class="flex h-10 items-center">
            <select
              id={gpId}
              value={portalState.filters.panchayat}
              onChange={(e) => updateFilter("panchayat", e.currentTarget.value)}
              class={filterSelectClass(portalState.filters.panchayat !== "ALL")}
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
          <label for={vilId} class={filterLabelClass(portalState.filters.village !== "ALL")}>
            ग्राम / वार्ड (Village)
          </label>
          <div class="flex h-10 items-center">
            <select
              id={vilId}
              value={portalState.filters.village}
              onChange={(e) => updateFilter("village", e.currentTarget.value)}
              class={filterSelectClass(portalState.filters.village !== "ALL")}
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
          <label for={catId} class={filterLabelClass(portalState.filters.category !== "ALL")}>
            कोटि (Category)
          </label>
          <div class="flex h-10 items-center">
            <select
              id={catId}
              value={portalState.filters.category}
              onChange={(e) => updateFilter("category", e.currentTarget.value)}
              class={filterSelectClass(portalState.filters.category !== "ALL")}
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
          <label for={jcId} class={filterLabelClass(portalState.filters.jobCard !== "ALL")}>
            जॉब कार्ड / एंट्री फ़िल्टर
          </label>
          <div class="flex h-10 items-center">
            <select
              id={jcId}
              value={portalState.filters.jobCard}
              onChange={(e) => updateFilter("jobCard", e.currentTarget.value)}
              class={filterSelectClass(portalState.filters.jobCard !== "ALL")}
            >
              <option value="ALL">सभी लाभुक ({jcFilterStats().total})</option>
              <option value="WITH_JC">✅ जॉब कार्ड अपडेट हुआ ({jcFilterStats().withJc})</option>
              <option value="WITHOUT_JC">⏳ जॉब कार्ड अपडेट नहीं हुआ ({jcFilterStats().withoutJc})</option>
              <option value="INVALID_JC">⚠️ गलत ग्राम/पंचायत कोड ({jcFilterStats().invalidJc})</option>
              <Show when={jcFilterStats().greenCount > 0}>
                <option value="STATUS_GREEN">🟢 Green Status ({jcFilterStats().greenCount})</option>
              </Show>
              <Show when={jcFilterStats().redCount > 0}>
                <option value="STATUS_RED">🔴 Red Status ({jcFilterStats().redCount})</option>
              </Show>
            </select>
          </div>
        </div>
      </div>

      {/* Organized 3-Group Action Toolbar (Progressively Disclosed) */}
      <Show when={showActionTabs() && toolsExpanded()}>
        <div class="grid grid-cols-1 gap-3 border-t border-stone-100 pt-3 xl:grid-cols-3">
          {/* Group 1: Sanction Proforma */}
          <div class="min-w-0 rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-stone-800">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                <span class="truncate">स्वीकृति प्रपत्र (Sanction)</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-semibold text-stone-500">
                चयनित: {actionCounts().selSanction} • नया: {actionCounts().newSanction}
              </span>
            </div>
            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-2 text-[11px] font-bold text-white shadow-2xs transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={13} class="shrink-0" aria-hidden="true" />
                <span class="truncate">
                  {props.pdfBusy ? "PDF बन रहा..." : `चयनित PDF (${actionCounts().selSanction})`}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-950 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={13} class="shrink-0 text-emerald-700" aria-hidden="true" />
                <span class="truncate">नया PDF ({actionCounts().newSanction})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintSanctionProforma()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-bold text-stone-800 transition hover:border-stone-300 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-65"
              >
                <FileText size={13} class="shrink-0 text-stone-500" aria-hidden="true" />
                <span class="truncate">संपूर्ण PDF</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-emerald-700" aria-hidden="true" />
                <span class="truncate">चयनित Excel ({actionCounts().selSanction})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-emerald-700" aria-hidden="true" />
                <span class="truncate">नया Excel ({actionCounts().newSanction})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportSanctionExcel()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-stone-500" aria-hidden="true" />
                <span class="truncate">संपूर्ण Excel</span>
              </button>
            </div>
          </div>

          {/* Group 2: Rejection Proforma */}
          <div class="min-w-0 rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-stone-800">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-full bg-rose-600" />
                <span class="truncate">अस्वीकृति / अयोग्य (Rejection)</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-semibold text-stone-500">
                चयनित: {actionCounts().selRejection} • नया: {actionCounts().newRejection}
              </span>
            </div>
            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-2 text-[11px] font-bold text-white shadow-2xs transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={13} class="shrink-0" aria-hidden="true" />
                <span class="truncate">चयनित PDF ({actionCounts().selRejection})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-900 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={13} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span class="truncate">नया PDF ({actionCounts().newRejection})</span>
              </button>
              <button
                type="button"
                disabled={Boolean(props.pdfBusy)}
                onClick={() => props.onPrintRejectionProforma()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-bold text-stone-800 transition hover:border-stone-300 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-65"
              >
                <FileX2 size={13} class="shrink-0 text-stone-500" aria-hidden="true" />
                <span class="truncate">संपूर्ण PDF</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel({ selectedOnly: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50/40 hover:text-rose-950 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span class="truncate">चयनित Excel ({actionCounts().selRejection})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel({ onlyNew: true })}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50/40 hover:text-rose-950 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span class="truncate">नया Excel ({actionCounts().newRejection})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportRejectionExcel()}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50/40 hover:text-rose-950 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <FileSpreadsheet size={13} class="shrink-0 text-stone-500" aria-hidden="true" />
                <span class="truncate">संपूर्ण Excel</span>
              </button>
            </div>
          </div>

          {/* Group 3: General Export, Awaas+ & Share */}
          <div class="min-w-0 rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
            <div class="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-stone-800">
              <span class="flex min-w-0 items-center gap-1.5 truncate">
                <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-full bg-sky-600" />
                <span class="truncate">Excel, Awaas+ व शेयर टूल्स</span>
              </span>
              <span class="tabular-metrics shrink-0 whitespace-nowrap text-[10px] font-semibold text-stone-500">
                चयनित JSON: {actionCounts().selAwaasJson}
              </span>
            </div>
            <div class={`grid gap-1.5 ${isSuper() ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
              <button
                type="button"
                onClick={() => props.onExportAwaasCsv(true)}
                class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-2 text-[11px] font-bold text-sky-950 transition hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-700"
              >
                <FileCode size={13} class="shrink-0 text-sky-700" aria-hidden="true" />
                <span class="truncate">चयनित JSON ({actionCounts().selAwaasJson})</span>
              </button>
              <button
                type="button"
                onClick={() => props.onExportAwaasCsv(false)}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-sky-300 hover:bg-sky-50/50 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-sky-700"
              >
                <FileCode size={13} class="shrink-0 text-sky-700" aria-hidden="true" />
                <span class="truncate">Awaas+ CSV</span>
              </button>
              <button
                type="button"
                onClick={props.onExportFullExcel}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <Download size={13} class="shrink-0 text-emerald-700" aria-hidden="true" />
                <span class="truncate">Excel (.xlsx)</span>
              </button>
              <Show when={isSuper()}>
                <button
                  type="button"
                  onClick={() => setPortalState("shareMobileModalOpen", true)}
                  class="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-sky-300 hover:bg-sky-50/50 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-sky-700"
                >
                  <Smartphone size={13} class="shrink-0 text-sky-700" aria-hidden="true" />
                  <span class="truncate">मोबाइल शेयर</span>
                </button>
              </Show>
              <a
                href={VBGRAMG_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                class={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-950 focus-visible:outline-2 focus-visible:outline-indigo-700 ${
                  isSuper() ? "col-span-2 sm:col-span-2" : ""
                }`}
              >
                <ExternalLink size={13} class="shrink-0 text-indigo-700" aria-hidden="true" />
                <span class="truncate">VB-G RAM G</span>
              </a>
            </div>
          </div>
        </div>
      </Show>
    </section>
  );
}

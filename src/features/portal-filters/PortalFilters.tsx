import { For, Show, createMemo, createUniqueId, type JSX } from "solid-js";
import { filteredRecords, portalState, resetFilters, setPortalState } from "@shared/db";
import {
  VBGRAMG_PORTAL_URL,
  formatPanchayatDisplay,
  getFilteredRecords,
  getLoggedInSahayak,
  getPanchayatCanonical,
  hasActualJobCard,
  isMasterUser,
  isSuperMasterUser,
  normKey,
  validateJobCardCode,
  type PortalFilters as PortalFiltersType,
} from "@shared/lib";

export interface PortalFiltersProps {
  onPrintSanctionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportSanctionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onPrintRejectionProforma: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportRejectionExcel: (opts?: { onlyNew?: boolean; selectedOnly?: boolean }) => void;
  onExportFullExcel: () => void;
  onExportAwaasCsv: (selectedOnly?: boolean) => void;
  onDownloadAwaasSample: () => void;
}

function SelectChevron(props: { toneClass?: string }): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      class={`pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 ${props.toneClass ?? "text-stone-500"}`}
    >
      <path
        fill-rule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clip-rule="evenodd"
      />
    </svg>
  );
}

export function PortalFilters(props: PortalFiltersProps): JSX.Element {
  const sahId = createUniqueId();
  const gpId = createUniqueId();
  const vilId = createUniqueId();
  const catId = createUniqueId();
  const jcId = createUniqueId();
  const searchId = createUniqueId();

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

  const excludeBase = (key: keyof PortalFiltersType) =>
    getFilteredRecords(
      portalState.records,
      portalState.auth,
      portalState.sahayaks,
      portalState.filters,
      portalState.villageJobCardPrefixes,
      portalState.learnedVillagePrefixes,
      validateJobCardCode,
      portalState.masterPanchayats,
      key,
    );

  const panchayatOptions = createMemo(() => {
    const base = excludeBase("panchayat");
    const counts = new Map<string, number>();
    for (const r of base) {
      const code = getPanchayatCanonical(r.panchayat, undefined, portalState.masterPanchayats);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    const items = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, count]) => ({
        code,
        label: `${formatPanchayatDisplay(code, portalState.masterPanchayats)} (${count})`,
      }));
    return { total: base.length, items };
  });

  const villageOptions = createMemo(() => {
    const base = excludeBase("village");
    const map = new Map<string, { label: string; count: number }>();
    for (const r of base) {
      const vLabel = String(r.village || "").trim();
      if (!vLabel) continue;
      const vk = normKey(vLabel);
      const prev = map.get(vk);
      if (prev) prev.count += 1;
      else map.set(vk, { label: vLabel, count: 1 });
    }
    const items = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    return { total: base.length, items };
  });

  const categoryOptions = createMemo(() => {
    const base = excludeBase("category");
    const counts = new Map<string, number>();
    let scStTotal = 0;
    for (const r of base) {
      const c = normKey(r.category || "") || "UNSPECIFIED";
      counts.set(c, (counts.get(c) ?? 0) + 1);
      if (c === "SC" || c === "ST") scStTotal += 1;
    }
    const ordered = ["SC", "ST", "OBC", "EBC", "GEN", "UR", "OTHERS"];
    const sorted = Array.from(counts.keys()).sort((a, b) => {
      const ia = ordered.indexOf(a);
      const ib = ordered.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return {
      total: base.length,
      scStTotal,
      showScSt: scStTotal > 0 || counts.has("SC") || counts.has("ST"),
      items: sorted.map((c) => ({
        value: c,
        label: `${c === "UNSPECIFIED" ? "कोटि दर्ज नहीं" : c} (${counts.get(c) ?? 0})`,
      })),
    };
  });

  const jcFilterStats = createMemo(() => {
    const base = excludeBase("jobCard");
    let withJc = 0;
    let withoutJc = 0;
    let invalidJc = 0;
    let greenCount = 0;
    let redCount = 0;
    for (const r of base) {
      if (hasActualJobCard(r.jobCard)) {
        withJc += 1;
        if (
          !validateJobCardCode(
            r,
            portalState.villageJobCardPrefixes,
            portalState.learnedVillagePrefixes,
            portalState.masterPanchayats,
          ).valid
        ) {
          invalidJc += 1;
        }
      } else {
        withoutJc += 1;
      }
      if (normKey(r.greenRedStatus) === "GREEN") greenCount += 1;
      else if (normKey(r.greenRedStatus) === "RED") redCount += 1;
    }
    return { total: base.length, withJc, withoutJc, invalidJc, greenCount, redCount };
  });

  const actionCounts = createMemo(() => {
    const list = filteredRecords();
    const selS = new Set(portalState.selectedSanctionIds);
    const selR = new Set(portalState.selectedRejectionIds);
    const selT = new Set(portalState.editingTableRows);
    let selSanction = 0;
    let newSanction = 0;
    let selRejection = 0;
    let newRejection = 0;
    let selAwaasJson = 0;

    for (const r of list) {
      if (r.status === "eligible") {
        if (selS.has(r.id)) selSanction++;
        if (!r.sanctionExported) newSanction++;
      } else if (r.status === "ineligible") {
        if (selR.has(r.id)) selRejection++;
        if (!r.rejectionExported) newRejection++;
      }
      if ((selS.has(r.id) || selT.has(r.id)) && hasActualJobCard(r.jobCard)) {
        selAwaasJson++;
      }
    }
    return { selSanction, newSanction, selRejection, newRejection, selAwaasJson };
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
    <section class="no-print rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div class="min-w-0">
          <label for={sahId} class="mb-1 block text-[11px] font-bold text-stone-500">
            सहायक
          </label>
          <div class="relative h-10">
            <select
              id={sahId}
              disabled={Boolean(loggedSah())}
              value={loggedSah() ? loggedSah()!.id : portalState.filters.sahayak}
              onChange={(e) => updateFilter("sahayak", e.currentTarget.value)}
              class="block h-10 w-full cursor-pointer appearance-none rounded-2xl border border-stone-300 bg-white pl-3 pr-8 text-xs font-bold leading-normal text-stone-900 focus:border-emerald-700 focus:outline-none disabled:cursor-not-allowed disabled:bg-stone-100"
            >
              <Show
                when={!loggedSah()}
                fallback={<option value={loggedSah()!.id}>{loggedSah()!.name}</option>}
              >
                <option value="ALL">सभी सहायक ({portalState.sahayaks.length})</option>
                <For each={portalState.sahayaks}>
                  {(s) => <option value={s.id}>{s.name}</option>}
                </For>
              </Show>
            </select>
            <SelectChevron />
          </div>
        </div>

        <div class="min-w-0">
          <label for={gpId} class="mb-1 block text-[11px] font-bold text-stone-500">
            पंचायत
          </label>
          <div class="relative h-10">
            <select
              id={gpId}
              value={portalState.filters.panchayat}
              onChange={(e) => updateFilter("panchayat", e.currentTarget.value)}
              class="block h-10 w-full cursor-pointer appearance-none rounded-2xl border border-stone-300 bg-white pl-3 pr-8 text-xs font-bold leading-normal text-stone-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">सभी पंचायतें ({panchayatOptions().total})</option>
              <For each={panchayatOptions().items}>
                {(item) => <option value={item.code}>{item.label}</option>}
              </For>
            </select>
            <SelectChevron />
          </div>
        </div>

        <div class="min-w-0">
          <label for={vilId} class="mb-1 block text-[11px] font-bold text-stone-500">
            ग्राम / वार्ड (Village)
          </label>
          <div class="relative h-10">
            <select
              id={vilId}
              value={portalState.filters.village}
              onChange={(e) => updateFilter("village", e.currentTarget.value)}
              class="block h-10 w-full cursor-pointer appearance-none rounded-2xl border border-stone-300 bg-white pl-3 pr-8 text-xs font-bold leading-normal text-stone-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">सभी गाँव / वार्ड ({villageOptions().total})</option>
              <For each={villageOptions().items}>
                {(item) => (
                  <option value={item.label}>
                    {item.label} ({item.count})
                  </option>
                )}
              </For>
            </select>
            <SelectChevron />
          </div>
        </div>

        <div class="min-w-0">
          <label for={catId} class="mb-1 block text-[11px] font-extrabold text-emerald-800">
            कोटि (Category)
          </label>
          <div class="relative h-10">
            <select
              id={catId}
              value={portalState.filters.category}
              onChange={(e) => updateFilter("category", e.currentTarget.value)}
              class="block h-10 w-full cursor-pointer appearance-none rounded-2xl border-2 border-emerald-400 bg-emerald-50/50 pl-3 pr-8 text-xs font-extrabold leading-normal text-emerald-950 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">सभी कोटि ({categoryOptions().total})</option>
              <Show when={categoryOptions().showScSt}>
                <option value="SC_ST">SC / ST एक साथ ({categoryOptions().scStTotal})</option>
              </Show>
              <For each={categoryOptions().items}>
                {(item) => <option value={item.value}>{item.label}</option>}
              </For>
            </select>
            <SelectChevron toneClass="text-emerald-800" />
          </div>
        </div>

        <div class="min-w-0">
          <label for={jcId} class="mb-1 block text-[11px] font-bold text-stone-500">
            जॉब कार्ड / एंट्री फ़िल्टर
          </label>
          <div class="relative h-10">
            <select
              id={jcId}
              value={portalState.filters.jobCard}
              onChange={(e) => updateFilter("jobCard", e.currentTarget.value)}
              class="block h-10 w-full cursor-pointer appearance-none rounded-2xl border border-stone-300 bg-white pl-3 pr-8 text-xs font-bold leading-normal text-stone-900 focus:border-emerald-700 focus:outline-none"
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
            <SelectChevron />
          </div>
        </div>

        <div class="min-w-0">
          <label for={searchId} class="mb-1 block text-[11px] font-bold text-stone-500">
            नाम / ID / जॉब कार्ड खोजें
          </label>
          <div class="relative h-10">
            <input
              id={searchId}
              type="text"
              value={portalState.filters.search}
              onInput={(e) => updateFilter("search", e.currentTarget.value)}
              placeholder="नाम, BH ID, पिता का नाम..."
              class="block h-10 w-full rounded-2xl border border-stone-300 bg-white pl-3 pr-8 text-xs font-semibold text-stone-900 focus:border-emerald-700 focus:outline-none"
            />
            <Show when={portalState.filters.search}>
              <button
                type="button"
                aria-label="खोज साफ करें"
                onClick={() => updateFilter("search", "")}
                class="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-stone-200 px-1.5 py-0.5 text-[10px] font-extrabold text-stone-700 hover:bg-stone-300"
              >
                ✕
              </button>
            </Show>
          </div>
        </div>
      </div>

      <div class="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="tabular-metrics rounded-full bg-stone-100 px-3 py-1.5 text-xs font-extrabold text-stone-700">
            कुल प्रदर्शित: {filteredRecords().length}
          </span>
          <Show when={hasActiveFilter()}>
            <button
              type="button"
              onClick={resetFilters}
              class="cursor-pointer rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100"
            >
              ✕ फ़िल्टर हटाएं
            </button>
          </Show>
        </div>

        <Show when={showActionTabs()}>
          <div class="flex flex-wrap items-center gap-2">
            <Show when={isSuper()}>
              <button
                type="button"
                onClick={() => setPortalState("shareMobileModalOpen", true)}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-sky-800"
              >
                <span>📲</span>
                <span>मोबाइल नंबर से शेयर करें</span>
              </button>
            </Show>
            <button
              type="button"
              onClick={() => props.onPrintSanctionProforma({ selectedOnly: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
            >
              <span>☑️</span>
              <span>चयनित PDF ({actionCounts().selSanction})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportSanctionExcel({ selectedOnly: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-950 shadow-sm transition hover:bg-emerald-100"
            >
              <span>☑️</span>
              <span>चयनित Excel ({actionCounts().selSanction})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onPrintSanctionProforma({ onlyNew: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-700"
            >
              <span>🆕</span>
              <span>नया प्रपत्र PDF ({actionCounts().newSanction})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onPrintSanctionProforma()}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-xs font-extrabold text-stone-950 shadow-sm transition hover:bg-amber-300"
            >
              <span>📑</span>
              <span>संपूर्ण प्रपत्र PDF (All)</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportSanctionExcel({ onlyNew: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-800"
            >
              <span>🆕</span>
              <span>नया प्रपत्र Excel ({actionCounts().newSanction})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportSanctionExcel()}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-950 shadow-sm transition hover:bg-amber-100"
            >
              <span>📗</span>
              <span>संपूर्ण प्रपत्र Excel (All)</span>
            </button>
            <button
              type="button"
              onClick={() => props.onPrintRejectionProforma({ selectedOnly: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-900"
            >
              <span>☑️</span>
              <span>चयनित अयोग्य PDF ({actionCounts().selRejection})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportRejectionExcel({ selectedOnly: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-950 shadow-sm transition hover:bg-rose-100"
            >
              <span>☑️</span>
              <span>चयनित अयोग्य Excel ({actionCounts().selRejection})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onPrintRejectionProforma({ onlyNew: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-pink-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-pink-800"
            >
              <span>🆕</span>
              <span>नया अस्वीकृति PDF ({actionCounts().newRejection})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportRejectionExcel({ onlyNew: true })}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-pink-300 bg-pink-50 px-3.5 text-xs font-extrabold text-pink-950 shadow-sm transition hover:bg-pink-100"
            >
              <span>🆕</span>
              <span>नया अस्वीकृति Excel ({actionCounts().newRejection})</span>
            </button>
            <button
              type="button"
              onClick={() => props.onPrintRejectionProforma()}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-700"
            >
              <span>🚫</span>
              <span>संपूर्ण अस्वीकृति PDF (All)</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportRejectionExcel()}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-950 shadow-sm transition hover:bg-rose-100"
            >
              <span>📕</span>
              <span>संपूर्ण अस्वीकृति Excel (All)</span>
            </button>
            <a
              href={VBGRAMG_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-extrabold text-indigo-900 transition hover:bg-indigo-100"
            >
              <span>🔗</span>
              <span>Master Link of VB-G RAM G</span>
            </a>
            <button
              type="button"
              onClick={props.onExportFullExcel}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-900"
            >
              <span>📥</span>
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportAwaasCsv(false)}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100"
            >
              <span>📄</span>
              <span>Awaas+ JSON CSV</span>
            </button>
            <button
              type="button"
              onClick={() => props.onExportAwaasCsv(true)}
              class="tabular-metrics inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-sky-800"
            >
              <span>☑️</span>
              <span>चयनित Awaas+ JSON ({actionCounts().selAwaasJson})</span>
            </button>
            <button
              type="button"
              onClick={props.onDownloadAwaasSample}
              title="Awaas+ JSON CSV का सैंपल फॉर्मेट डाउनलोड करें"
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 text-xs font-extrabold text-cyan-900 transition hover:bg-cyan-100"
            >
              <span>📋</span>
              <span>Awaas+ JSON Sample</span>
            </button>
          </div>
        </Show>
      </div>
    </section>
  );
}

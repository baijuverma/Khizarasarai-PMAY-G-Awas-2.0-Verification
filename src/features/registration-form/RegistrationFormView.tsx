import { For, Show, createEffect, createMemo, createSignal, createUniqueId, type JSX } from "solid-js";
import {
  CheckCircle2,
  Compass,
  CreditCard,
  FileDown,
  FileText,
  Landmark,
  LoaderCircle,
  MapPin,
  PenTool,
  Search,
  UserCheck,
  Wheat,
} from "lucide-solid";
import { fbRecordsLoading, filteredRecords, idbHydrating, portalState, reloadFromFirebase } from "@shared/db";
import { matchesSearchQuery, type BeneficiaryRecord } from "@shared/lib";
import { DataStateView } from "@shared/ui";
import {
  generateSeparateRegistrationPdfs,
  generateThreePageRegistrationPdf,
  includeBdoSig,
  includeSahayakSig,
  regPdfGenerating,
} from "./api";
import { buildRegistrationFormData, buildRegistrationPdfFilename } from "./logic";
import { regBatchProgress, setIncludeBdoSig, setIncludeSahayakSig } from "./pdf-state";

type ScopeMode = "sanctioned" | "all";

function formatCompactBadge(count: number): string {
  if (count < 1000) return String(count);
  const k = count / 1000;
  if (k < 10) return `${Number(k.toFixed(1))}k`;
  if (k < 1000) return `${Math.round(k)}k`;
  const m = count / 1_000_000;
  return `${Number(m.toFixed(1))}M`;
}

export function RegistrationFormView(): JSX.Element {
  const searchInputId = createUniqueId();
  const [scopeMode, setScopeMode] = createSignal<ScopeMode>("sanctioned");
  const [query, setQuery] = createSignal("");
  const [selectedId, setSelectedId] = createSignal("");
  const [batchSelectedIds, setBatchSelectedIds] = createSignal<string[]>([]);

  const scopedRecords = createMemo(() => {
    const all = filteredRecords();
    const sanctioned = all.filter((r) => r.districtSanctioned);
    return {
      sanctioned,
      all,
    };
  });

  const activeList = createMemo(() => {
    const base = scopeMode() === "sanctioned" ? scopedRecords().sanctioned : scopedRecords().all;
    const q = query().trim();
    if (!q) return base.slice(0, 60);
    return base
      .filter((r) =>
        matchesSearchQuery(
          `${r.name} ${r.regNo} ${r.id} ${r.father} ${r.panchayat} ${r.village} ${r.aadhaarNo} ${r.jobCard}`,
          q,
        ),
      )
      .slice(0, 60);
  });

  const selectedBatchInView = createMemo(() => {
    const visibleIds = new Set(activeList().map((r) => r.id));
    return batchSelectedIds().filter((id) => visibleIds.has(id));
  });

  const toggleBatchId = (recId: string) => {
    setBatchSelectedIds((prev) =>
      prev.includes(recId) ? prev.filter((id) => id !== recId) : [...prev, recId],
    );
  };

  createEffect(() => {
    const list = activeList();
    const current = selectedId();
    if (list.length > 0 && !list.some((r) => r.id === current)) {
      setSelectedId(list[0].id);
    }
  });

  const selectedRecord = createMemo<BeneficiaryRecord | undefined>(() => {
    const id = selectedId();
    return activeList().find((r) => r.id === id) ?? activeList()[0];
  });

  const previewPayload = createMemo(() => {
    const rec = selectedRecord();
    if (!rec) return null;
    return {
      rec,
      filename: buildRegistrationPdfFilename(rec),
      data: buildRegistrationFormData(rec, {
        masterPanchayats: portalState.masterPanchayats,
        sahayaks: portalState.sahayaks,
      }),
    };
  });

  const isLoading = () =>
    (fbRecordsLoading() || idbHydrating()) && portalState.records.length === 0;

  return (
    <section class="space-y-4 overflow-x-clip">
      <div class="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="flex items-center gap-2 text-sm font-extrabold text-emerald-950 sm:text-base">
              <FileText size={17} class="shrink-0 text-purple-700" aria-hidden="true" />
              <span class="truncate">3-पेज रजिस्ट्रेशन फॉर्म PDF (A4 वेक्टर प्रिंट)</span>
            </h2>
            <p class="mt-0.5 text-xs font-medium text-stone-600">
              Page 1: निबंधन फार्म • Page 2: नजरी नक्शा एवं चौहद्दी • Page 3: शपथ-पत्र — सभी विवरण स्वतः फ़ेच होते हैं
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-ui="regform-scope-sanctioned"
              onClick={() => setScopeMode("sanctioned")}
              class={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                scopeMode() === "sanctioned"
                  ? "border-emerald-800 bg-emerald-700 text-white shadow-xs"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <Landmark size={14} class="shrink-0" aria-hidden="true" />
              <span>जिला से स्वीकृत</span>
              <span
                title={scopedRecords().sanctioned.length.toLocaleString("en-IN")}
                class={`tabular-metrics shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  scopeMode() === "sanctioned"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-100 text-emerald-900"
                }`}
              >
                {formatCompactBadge(scopedRecords().sanctioned.length)}
              </span>
            </button>

            <button
              type="button"
              data-ui="regform-scope-all"
              onClick={() => setScopeMode("all")}
              class={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                scopeMode() === "all"
                  ? "border-purple-800 bg-purple-700 text-white shadow-xs"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <UserCheck size={14} class="shrink-0" aria-hidden="true" />
              <span>सभी लाभुक</span>
              <span
                title={scopedRecords().all.length.toLocaleString("en-IN")}
                class={`tabular-metrics shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  scopeMode() === "all" ? "bg-white/20 text-white" : "bg-stone-200 text-stone-800"
                }`}
              >
                {formatCompactBadge(scopedRecords().all.length)}
              </span>
            </button>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-700">
            <PenTool size={13} class="shrink-0 text-purple-700" aria-hidden="true" />
            <span>डिजिटल Sign (Optional):</span>
          </span>
          <button
            type="button"
            aria-pressed={includeSahayakSig()}
            data-ui="regform-toggle-sahayak-sig"
            onClick={() => setIncludeSahayakSig((v) => !v)}
            class={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
              includeSahayakSig()
                ? "border-emerald-700 bg-emerald-700 text-white shadow-xs"
                : "border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
            }`}
          >
            <span>सहायक Sign: {includeSahayakSig() ? "ON" : "OFF"}</span>
          </button>
          <button
            type="button"
            aria-pressed={includeBdoSig()}
            data-ui="regform-toggle-bdo-sig"
            onClick={() => setIncludeBdoSig((v) => !v)}
            class={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
              includeBdoSig()
                ? "border-indigo-700 bg-indigo-700 text-white shadow-xs"
                : "border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
            }`}
          >
            <span>BDO Sign: {includeBdoSig() ? "ON" : "OFF"}</span>
          </button>
          <span class="text-[11px] font-medium text-stone-500">
            (OFF रहने पर केवल सहायक का नाम दिखेगा — जब चाहें ON/OFF करें)
          </span>
        </div>

        <div class="mt-3">
          <label for={searchInputId} class="sr-only">
            लाभुक का नाम, Ben ID, पिता/पति या पंचायत खोजें
          </label>
          <div class="relative">
            <Search
              size={15}
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              data-ui="regform-search-input"
              type="search"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="लाभुक का नाम, Ben ID (BH...), पिता/पति, आधार या पंचायत से खोजें..."
              class="min-h-11 w-full rounded-xl border border-stone-300 bg-stone-50/60 pl-10 pr-4 text-xs font-semibold text-stone-900 focus:border-purple-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <DataStateView
        isLoading={isLoading()}
        isError={false}
        isEmpty={activeList().length === 0}
        emptyTitle={
          scopeMode() === "sanctioned"
            ? "जिला से स्वीकृत सूची में कोई लाभुक नहीं मिला"
            : "खोज से मेल खाने वाला कोई लाभुक नहीं मिला"
        }
        emptyDescription="फ़िल्टर बदलें या 'सभी लाभुक' टैब चुनकर किसी भी लाभुक का 3-पेज रजिस्ट्रेशन फॉर्म डाउनलोड करें।"
        emptyAction={
          scopeMode() === "sanctioned" && scopedRecords().all.length > 0 ? (
            <button
              type="button"
              onClick={() => setScopeMode("all")}
              class="min-h-11 cursor-pointer rounded-xl bg-purple-700 px-4 text-xs font-extrabold text-white hover:bg-purple-800"
            >
              सभी लाभुक देखें
            </button>
          ) : undefined
        }
        onRetry={() => void reloadFromFirebase()}
        skeleton={
          <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div class="h-64 animate-pulse rounded-2xl bg-stone-200 lg:col-span-5" />
            <div class="h-64 animate-pulse rounded-2xl bg-stone-200 lg:col-span-7" />
          </div>
        }
      >
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div class="min-w-0 space-y-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm lg:col-span-5">
            <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-extrabold text-stone-700">
              <span>लाभुक चुनें</span>
              <span class="tabular-metrics text-stone-500">
                प्रदर्शित: {activeList().length} • चयनित: {selectedBatchInView().length}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => setBatchSelectedIds(activeList().map((r) => r.id))}
                class="min-h-8 cursor-pointer rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                सभी चुनें
              </button>
              <Show when={selectedBatchInView().length > 0}>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds([])}
                  class="min-h-8 cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 text-[11px] font-extrabold text-stone-700 hover:bg-stone-100"
                >
                  चयन हटाएं
                </button>
              </Show>
              <button
                type="button"
                data-ui="regform-batch-download"
                disabled={regPdfGenerating() || selectedBatchInView().length === 0}
                onClick={() => void generateSeparateRegistrationPdfs(selectedBatchInView())}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-purple-800 px-3 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-purple-900 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
              >
                <Show
                  when={regPdfGenerating() && regBatchProgress()}
                  fallback={<FileDown size={13} class="shrink-0" aria-hidden="true" />}
                >
                  <LoaderCircle size={13} class="animate-spin shrink-0" aria-hidden="true" />
                </Show>
                <span class="tabular-metrics">
                  {regPdfGenerating() && regBatchProgress()
                    ? `PDF बन रहा (${regBatchProgress()?.current}/${regBatchProgress()?.total})...`
                    : `चयनित अलग-अलग PDF (${selectedBatchInView().length})`}
                </span>
              </button>
            </div>
            <div class="max-h-[30rem] space-y-2 overflow-y-auto pr-1">
              <For each={activeList()}>
                {(rec) => {
                  const isSel = () => selectedRecord()?.id === rec.id;
                  const isChecked = () => batchSelectedIds().includes(rec.id);
                  return (
                    <div
                      class={`flex items-start gap-2.5 rounded-xl border-2 p-2.5 transition ${
                        isSel()
                          ? "border-purple-700 bg-purple-50/75 shadow-xs"
                          : "border-stone-200 bg-white hover:border-purple-300 hover:bg-stone-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked()}
                        onChange={() => toggleBatchId(rec.id)}
                        aria-label={`${rec.name || rec.regNo || rec.id} को बैच PDF के लिए चुनें`}
                        class="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-purple-700"
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedId(rec.id)}
                        class="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="min-w-0 truncate text-xs font-extrabold text-stone-900">
                            {rec.name || "(बिना नाम)"}
                          </span>
                          <span class="tabular-metrics shrink-0 font-mono text-[11px] font-bold text-purple-800">
                            {rec.regNo || rec.id}
                          </span>
                        </div>
                        <div class="mt-0.5 truncate text-[11px] font-semibold text-stone-600">
                          पिता/पति: {rec.father || "-"} • {rec.panchayat}
                          {rec.village ? ` (${rec.village})` : ""}
                        </div>
                      </button>
                    </div>
                  );
                }}
              </For>
            </div>
          </div>

          <div class="min-w-0 lg:col-span-7">
            <Show when={previewPayload()}>
              {(pv) => (
                <div class="space-y-4 rounded-2xl border-2 border-purple-200 bg-white p-4 shadow-sm sm:p-5">
                  <div class="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <h3 class="min-w-0 truncate text-base font-extrabold text-stone-900">
                          {pv().data.beneficiaryName || "(नाम दर्ज नहीं)"}
                        </h3>
                        <span class="tabular-metrics rounded-md bg-purple-100 px-2 py-0.5 font-mono text-xs font-extrabold text-purple-900">
                          {pv().data.benId}
                        </span>
                        <Show when={pv().rec.districtSanctioned}>
                          <span class="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                            <CheckCircle2 size={11} class="shrink-0" aria-hidden="true" />
                            <span>जिला स्वीकृत</span>
                          </span>
                        </Show>
                      </div>
                      <p class="mt-1 truncate text-xs font-semibold text-stone-500">
                        फ़ाइल नाम: <span class="font-mono text-stone-800">{pv().filename}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      data-ui="regform-download-pdf"
                      disabled={regPdfGenerating()}
                      onClick={() => void generateThreePageRegistrationPdf(pv().rec.id)}
                      class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-purple-800 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-purple-900 disabled:cursor-wait disabled:opacity-65"
                    >
                      <Show
                        when={regPdfGenerating()}
                        fallback={<FileDown size={15} class="shrink-0" aria-hidden="true" />}
                      >
                        <LoaderCircle size={15} class="shrink-0 animate-spin" aria-hidden="true" />
                      </Show>
                      <span>
                        {regPdfGenerating()
                          ? "3-पेज PDF बन रहा..."
                          : "3-पेज रजि. फॉर्म PDF डाउनलोड"}
                      </span>
                    </button>
                  </div>

                  <div class="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div class="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-3">
                      <div class="text-[11px] font-bold text-stone-500">पिता / पति का नाम</div>
                      <div class="mt-0.5 truncate font-extrabold text-stone-900">
                        {pv().data.fatherHusbandName || "—"}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-3">
                      <div class="flex items-center gap-1 text-[11px] font-bold text-stone-500">
                        <MapPin size={12} class="shrink-0 text-emerald-700" aria-hidden="true" />
                        <span>पंचायत / ग्राम / कोटि</span>
                      </div>
                      <div class="mt-0.5 truncate font-extrabold text-stone-900">
                        {pv().data.panchayatDisplay || "—"}
                        {pv().data.village ? ` • ${pv().data.village}` : ""}
                        {pv().data.category ? ` • ${pv().data.category}` : ""}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <div class="flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                        <CreditCard size={12} class="shrink-0" aria-hidden="true" />
                        <span>आधार / जॉब कार्ड / Priority</span>
                      </div>
                      <div class="tabular-metrics mt-0.5 truncate font-mono font-extrabold text-stone-900">
                        {pv().data.aadhaarNo || "—"} • Prio: {pv().data.priorityNo || "—"}
                      </div>
                      <div class="mt-0.5 truncate font-mono text-[11px] font-bold text-stone-700">
                        JC: {pv().data.jobCardNo || "—"}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                      <div class="flex items-center gap-1 text-[11px] font-bold text-sky-900">
                        <Wheat size={12} class="shrink-0" aria-hidden="true" />
                        <span>खाता / खेसरा (Plot No.)</span>
                      </div>
                      <div class="tabular-metrics mt-0.5 truncate font-extrabold text-stone-900">
                        {pv().data.khataKhesra || "—"}
                        {pv().data.khataNo || pv().data.khesraNo
                          ? ` (खाता: ${pv().data.khataNo || "-"} / खेसरा: ${pv().data.khesraNo || "-"})`
                          : ""}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-amber-200 bg-amber-50/60 p-3 sm:col-span-2">
                      <div class="flex items-center gap-1 text-[11px] font-bold text-amber-900">
                        <Compass size={12} class="shrink-0" aria-hidden="true" />
                        <span>चौहद्दी विवरण (उत्तर / दक्षिण / पूर्व / पश्चिम)</span>
                      </div>
                      <div class="mt-1 grid grid-cols-2 gap-2 text-[11px] font-bold text-stone-800 sm:grid-cols-4">
                        <div class="truncate">उ०: {pv().data.chauhaddiNorth || "—"}</div>
                        <div class="truncate">द०: {pv().data.chauhaddiSouth || "—"}</div>
                        <div class="truncate">पू०: {pv().data.chauhaddiEast || "—"}</div>
                        <div class="truncate">प०: {pv().data.chauhaddiWest || "—"}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </Show>
          </div>
        </div>
      </DataStateView>
    </section>
  );
}

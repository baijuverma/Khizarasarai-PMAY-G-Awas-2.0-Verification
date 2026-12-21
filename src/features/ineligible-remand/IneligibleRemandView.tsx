import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  type JSX,
} from "solid-js";
import {
  CalendarCheck,
  Check,
  CircleX,
  FileDown,
  FileText,
  LoaderCircle,
  MapPin,
  PenTool,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
} from "lucide-solid";
import {
  bulkSaveIneligibleReason,
  fbRecordsLoading,
  filteredRecords,
  idbHydrating,
  portalState,
  reloadFromFirebase,
  saveRecordIneligibleReason,
  saveStateToLocal,
  scheduleFirebaseMetaPush,
  setPortalState,
} from "@shared/db";
import {
  getSahayakForPanchayat,
  isReadOnlyUser,
  isSuperMasterUser,
  matchesSearchQuery,
  todayFormatted,
  type BeneficiaryRecord,
} from "@shared/lib";
import { DataStateView } from "@shared/ui";
import {
  generateBatchIneligibleRemandPdfs,
  generateIneligibleRemandPdf,
  remandBatchProgress,
  remandPdfGenerating,
} from "./api";
import {
  REMAND_INELIGIBLE_CRITERIA,
  buildIneligibleRemandData,
  buildRemandPdfFilename,
  isPlaceholderOrEligibleRemark,
} from "./logic";

type RemandScope = "ineligible" | "today_ineligible" | "all";

function formatCompactBadge(count: number): string {
  if (count < 1000) return String(count);
  const k = count / 1000;
  if (k < 10) return `${Number(k.toFixed(1))}k`;
  if (k < 1000) return `${Math.round(k)}k`;
  const m = count / 1_000_000;
  return `${Number(m.toFixed(1))}M`;
}

export function IneligibleRemandView(): JSX.Element {
  const searchInputId = createUniqueId();
  const abhilekhInputId = createUniqueId();
  const actionDateInputId = createUniqueId();
  const gramSabhaDateInputId = createUniqueId();
  const forwardDateInputId = createUniqueId();
  const ddcDateInputId = createUniqueId();
  const tolaInputId = createUniqueId();
  const reasonSelectId = createUniqueId();
  const customReasonInputId = createUniqueId();

  const [scopeMode, setScopeMode] = createSignal<RemandScope>("ineligible");
  const [query, setQuery] = createSignal("");
  const [selectedId, setSelectedId] = createSignal("");
  const [batchSelectedIds, setBatchSelectedIds] = createSignal<string[]>([]);
  const [customReasonDraft, setCustomReasonDraft] = createSignal("");

  const [abhilekhNo, setAbhilekhNo] = createSignal("");
  const [actionDate, setActionDate] = createSignal("");
  const [gramSabhaDate, setGramSabhaDate] = createSignal("");
  const [forwardDate, setForwardDate] = createSignal("");
  const [ddcDate, setDdcDate] = createSignal("");
  const [tolaOverride, setTolaOverride] = createSignal("");

  const isSuper = () => isSuperMasterUser(portalState.auth);
  const isReadOnly = () => isReadOnlyUser(portalState.auth);
  const showReasonEnabled = () => portalState.enableRemandReason !== false;

  const scopedRecords = createMemo(() => {
    const all = filteredRecords();
    const today = todayFormatted();
    const ineligible = all.filter((r) => r.status === "ineligible");
    const todayIneligible = ineligible.filter((r) => r.verifiedDate === today);
    return { ineligible, todayIneligible, all };
  });

  const activeList = createMemo(() => {
    const buckets = scopedRecords();
    const base =
      scopeMode() === "ineligible"
        ? buckets.ineligible
        : scopeMode() === "today_ineligible"
          ? buckets.todayIneligible
          : buckets.all;
    const q = query().trim();
    if (!q) return base.slice(0, 80);
    return base
      .filter((r) =>
        matchesSearchQuery(
          `${r.name} ${r.regNo} ${r.id} ${r.father} ${r.panchayat} ${r.village} ${r.rejectionReason} ${r.remarks}`,
          q,
        ),
      )
      .slice(0, 80);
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

  createEffect(() => {
    const rec = selectedRecord();
    const raw = rec ? rec.rejectionReason || rec.remarks : "";
    setCustomReasonDraft(isPlaceholderOrEligibleRemark(raw) ? "" : raw);
  });

  const optionalInputs = () => ({
    abhilekhNo: abhilekhNo(),
    actionDate: actionDate(),
    gramSabhaDate: gramSabhaDate(),
    forwardDate: forwardDate(),
    ddcDate: ddcDate(),
    tola: tolaOverride(),
    showReason: showReasonEnabled(),
  });

  const selectedSahayak = createMemo(() => {
    const rec = selectedRecord();
    if (!rec) return null;
    return getSahayakForPanchayat(
      rec.panchayat,
      portalState.sahayaks,
      portalState.masterPanchayats,
    );
  });

  const previewPayload = createMemo(() => {
    const rec = selectedRecord();
    if (!rec) return null;
    const assignedSahayak = selectedSahayak();
    const masterOn = Boolean(portalState.enableDigitalSignatures);
    return {
      rec,
      filename: buildRemandPdfFilename(rec),
      sigStatus: {
        masterOn,
        sahayakOn:
          masterOn &&
          portalState.enableSahayakSignature !== false &&
          assignedSahayak?.enableSignature !== false &&
          Boolean(assignedSahayak?.signature),
        supOn:
          masterOn &&
          portalState.enableSupervisorSignature !== false &&
          Boolean(portalState.supervisorSignature),
        bdoOn:
          masterOn && portalState.enableBdoSignature !== false && Boolean(portalState.bdoSignature),
        ddcOn:
          masterOn && portalState.enableDdcSignature !== false && Boolean(portalState.ddcSignature),
      },
      data: buildIneligibleRemandData(rec, {
        masterPanchayats: portalState.masterPanchayats,
        sahayaks: portalState.sahayaks,
        supervisorName: portalState.supervisorName || "पंकज कुमार",
        ...optionalInputs(),
      }),
    };
  });

  const persistMasterSigToggle = () => {
    saveStateToLocal();
    scheduleFirebaseMetaPush();
  };

  const toggleRemandReasonEnabled = () => {
    setPortalState("enableRemandReason", portalState.enableRemandReason === false);
    persistMasterSigToggle();
  };

  const isLoading = () =>
    (fbRecordsLoading() || idbHydrating()) && portalState.records.length === 0;

  return (
    <section class="space-y-4 overflow-x-clip">
      <div class="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 class="flex items-center gap-2 text-sm font-extrabold text-rose-950 sm:text-base">
              <FileText size={17} class="shrink-0 text-rose-700" aria-hidden="true" />
              <span class="truncate">अयोग्य परिवार पुनरावलोकन एवं Remand अभिलेख PDF (A4 वेक्टर)</span>
            </h2>
            <p class="mt-0.5 text-xs font-medium text-stone-600">
              ग्राम सभा अनुमोदन व DDC वापसी अभिलेख — Ben ID + नाम + REMAND के साथ सिंगल एवं मल्टी डाउनलोड
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-ui="remand-scope-ineligible"
              onClick={() => setScopeMode("ineligible")}
              class={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                scopeMode() === "ineligible"
                  ? "border-rose-800 bg-rose-700 text-white shadow-xs"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <CircleX size={14} class="shrink-0" aria-hidden="true" />
              <span>केवल अयोग्य</span>
              <span
                title={scopedRecords().ineligible.length.toLocaleString("en-IN")}
                class={`tabular-nums shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  scopeMode() === "ineligible"
                    ? "bg-white/20 text-white"
                    : "bg-rose-100 text-rose-900"
                }`}
              >
                {formatCompactBadge(scopedRecords().ineligible.length)}
              </span>
            </button>

            <button
              type="button"
              data-ui="remand-scope-today"
              onClick={() => setScopeMode("today_ineligible")}
              class={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                scopeMode() === "today_ineligible"
                  ? "border-pink-800 bg-pink-700 text-white shadow-xs"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <CalendarCheck size={14} class="shrink-0" aria-hidden="true" />
              <span>आज के अयोग्य</span>
              <span
                title={scopedRecords().todayIneligible.length.toLocaleString("en-IN")}
                class={`tabular-nums shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  scopeMode() === "today_ineligible"
                    ? "bg-white/20 text-white"
                    : "bg-pink-100 text-pink-900"
                }`}
              >
                {formatCompactBadge(scopedRecords().todayIneligible.length)}
              </span>
            </button>

            <button
              type="button"
              data-ui="remand-scope-all"
              onClick={() => setScopeMode("all")}
              class={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                scopeMode() === "all"
                  ? "border-stone-800 bg-stone-800 text-white shadow-xs"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <UserCheck size={14} class="shrink-0" aria-hidden="true" />
              <span>सभी लाभुक</span>
              <span
                title={scopedRecords().all.length.toLocaleString("en-IN")}
                class={`tabular-nums shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  scopeMode() === "all" ? "bg-white/20 text-white" : "bg-stone-200 text-stone-800"
                }`}
              >
                {formatCompactBadge(scopedRecords().all.length)}
              </span>
            </button>
          </div>
        </div>

        {/* Master Admin Signature Control Strip */}
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-700">
              <PenTool size={13} class="shrink-0 text-rose-700" aria-hidden="true" />
              <span>मास्टर डिजिटल Sign नियंत्रण:</span>
            </span>

            <Show
              when={isSuper()}
              fallback={
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-bold text-stone-600">
                    <ShieldCheck size={12} class="shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>
                      मास्टर: {portalState.enableDigitalSignatures ? "ON" : "OFF"} • सहायक:{" "}
                      {portalState.enableSahayakSignature !== false ? "ON" : "OFF"} • पर्यवेक्षक:{" "}
                      {portalState.enableSupervisorSignature !== false ? "ON" : "OFF"} • BDO:{" "}
                      {portalState.enableBdoSignature !== false ? "ON" : "OFF"} • DDC:{" "}
                      {portalState.enableDdcSignature !== false ? "ON" : "OFF"}
                    </span>
                  </span>
                  <Show when={!isReadOnly()}>
                    <button
                      type="button"
                      data-ui="remand-toggle-reason"
                      aria-pressed={showReasonEnabled()}
                      onClick={toggleRemandReasonEnabled}
                      class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                        showReasonEnabled()
                          ? "border-rose-700 bg-rose-700 text-white"
                          : "border-stone-300 bg-stone-50 text-stone-700"
                      }`}
                    >
                      <span>अयोग्य कारण: {showReasonEnabled() ? "ON" : "OFF"}</span>
                    </button>
                  </Show>
                </div>
              }
            >
              <button
                type="button"
                aria-pressed={Boolean(portalState.enableDigitalSignatures)}
                onClick={() => {
                  setPortalState("enableDigitalSignatures", !portalState.enableDigitalSignatures);
                  persistMasterSigToggle();
                }}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  portalState.enableDigitalSignatures
                    ? "border-indigo-700 bg-indigo-700 text-white"
                    : "border-rose-300 bg-rose-50 text-rose-800"
                }`}
              >
                <span>मास्टर Sign: {portalState.enableDigitalSignatures ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                aria-pressed={portalState.enableSahayakSignature !== false}
                onClick={() => {
                  setPortalState(
                    "enableSahayakSignature",
                    portalState.enableSahayakSignature === false,
                  );
                  persistMasterSigToggle();
                }}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  portalState.enableSahayakSignature !== false
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-700"
                }`}
              >
                <span>
                  सहायक (सभी): {portalState.enableSahayakSignature !== false ? "ON" : "OFF"}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={portalState.enableSupervisorSignature !== false}
                onClick={() => {
                  setPortalState(
                    "enableSupervisorSignature",
                    portalState.enableSupervisorSignature === false,
                  );
                  persistMasterSigToggle();
                }}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  portalState.enableSupervisorSignature !== false
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-700"
                }`}
              >
                <span>
                  पर्यवेक्षक: {portalState.enableSupervisorSignature !== false ? "ON" : "OFF"}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={portalState.enableBdoSignature !== false}
                onClick={() => {
                  setPortalState("enableBdoSignature", portalState.enableBdoSignature === false);
                  persistMasterSigToggle();
                }}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  portalState.enableBdoSignature !== false
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-700"
                }`}
              >
                <span>BDO: {portalState.enableBdoSignature !== false ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                aria-pressed={portalState.enableDdcSignature !== false}
                onClick={() => {
                  setPortalState("enableDdcSignature", portalState.enableDdcSignature === false);
                  persistMasterSigToggle();
                }}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  portalState.enableDdcSignature !== false
                    ? "border-purple-700 bg-purple-700 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-700"
                }`}
              >
                <span>DDC (गया): {portalState.enableDdcSignature !== false ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                data-ui="remand-toggle-reason"
                aria-pressed={showReasonEnabled()}
                onClick={toggleRemandReasonEnabled}
                class={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                  showReasonEnabled()
                    ? "border-rose-700 bg-rose-700 text-white"
                    : "border-stone-300 bg-stone-50 text-stone-700"
                }`}
              >
                <span>अयोग्य कारण: {showReasonEnabled() ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                onClick={() => setPortalState("setupModalOpen", true)}
                class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 text-[11px] font-extrabold text-indigo-950 hover:bg-indigo-100"
              >
                <Settings size={12} class="shrink-0" aria-hidden="true" />
                <span>Sign अपलोड / सहायक ON-OFF</span>
              </button>
            </Show>
          </div>
        </div>

        {/* Optional Document Fields (blank by default -> preserves exact image dot blanks) */}
        <div class="mt-3 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3 sm:grid-cols-3 lg:grid-cols-6">
          <div class="min-w-0">
            <label
              for={abhilekhInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              अभिलेख संख्या (Opt.)
            </label>
            <input
              id={abhilekhInputId}
              type="text"
              value={abhilekhNo()}
              onInput={(e) => setAbhilekhNo(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
          <div class="min-w-0">
            <label
              for={actionDateInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              प्रखंड तिथि दिनांक (Opt.)
            </label>
            <input
              id={actionDateInputId}
              type="text"
              value={actionDate()}
              onInput={(e) => setActionDate(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
          <div class="min-w-0">
            <label
              for={gramSabhaDateInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              ग्राम सभा दिनांक (Opt.)
            </label>
            <input
              id={gramSabhaDateInputId}
              type="text"
              value={gramSabhaDate()}
              onInput={(e) => setGramSabhaDate(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
          <div class="min-w-0">
            <label
              for={forwardDateInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              BDO अग्रसारण दिनांक (Opt.)
            </label>
            <input
              id={forwardDateInputId}
              type="text"
              value={forwardDate()}
              onInput={(e) => setForwardDate(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
          <div class="min-w-0">
            <label
              for={ddcDateInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              DDC तिथि दिनांक (Opt.)
            </label>
            <input
              id={ddcDateInputId}
              type="text"
              value={ddcDate()}
              onInput={(e) => setDdcDate(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
          <div class="min-w-0">
            <label
              for={tolaInputId}
              class="mb-0.5 block truncate text-[10px] font-bold text-stone-500"
            >
              टोला (Opt.)
            </label>
            <input
              id={tolaInputId}
              type="text"
              value={tolaOverride()}
              onInput={(e) => setTolaOverride(e.currentTarget.value)}
              placeholder="खाली = डॉट लाइन"
              class="min-h-8 w-full rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 text-[11px] font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div class="mt-3">
          <label for={searchInputId} class="sr-only">
            अयोग्य लाभुक का नाम, Ben ID, पिता/पति या पंचायत खोजें
          </label>
          <div class="relative">
            <Search
              size={15}
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              data-ui="remand-search-input"
              type="search"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="लाभुक का नाम, Ben ID (BH...), पिता/पति, कारण या पंचायत से खोजें..."
              class="min-h-11 w-full rounded-xl border border-stone-300 bg-stone-50/60 pl-10 pr-4 text-xs font-semibold text-stone-900 focus:border-rose-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <DataStateView
        isLoading={isLoading()}
        isError={false}
        isEmpty={activeList().length === 0}
        emptyTitle="इस सूची में कोई अयोग्य लाभुक नहीं मिला"
        emptyDescription="फ़िल्टर बदलें या सत्यापित सूची में अयोग्य लाभुकों का चयन करें।"
        emptyAction={
          scopeMode() !== "all" && scopedRecords().all.length > 0 ? (
            <button
              type="button"
              onClick={() => setScopeMode("all")}
              class="min-h-11 cursor-pointer rounded-xl bg-rose-700 px-4 text-xs font-extrabold text-white hover:bg-rose-800"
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
              <span>अयोग्य लाभुक चुनें</span>
              <span class="tabular-nums text-stone-500">
                प्रदर्शित: {activeList().length} • चयनित: {selectedBatchInView().length}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => setBatchSelectedIds(activeList().map((r) => r.id))}
                class="min-h-8 cursor-pointer rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-[11px] font-extrabold text-rose-900 hover:bg-rose-100"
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
                data-ui="remand-batch-download"
                disabled={remandPdfGenerating() || selectedBatchInView().length === 0}
                onClick={() =>
                  void generateBatchIneligibleRemandPdfs(selectedBatchInView(), optionalInputs())
                }
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-800 px-3 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-rose-900 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
              >
                <Show
                  when={remandPdfGenerating() && remandBatchProgress()}
                  fallback={<FileDown size={13} class="shrink-0" aria-hidden="true" />}
                >
                  <LoaderCircle size={13} class="animate-spin shrink-0" aria-hidden="true" />
                </Show>
                <span class="tabular-nums">
                  {remandPdfGenerating() && remandBatchProgress()
                    ? `Remand PDF (${remandBatchProgress()?.current}/${remandBatchProgress()?.total})...`
                    : `चयनित अलग-अलग Remand PDF (${selectedBatchInView().length})`}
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
                          ? "border-rose-700 bg-rose-50/75 shadow-xs"
                          : "border-stone-200 bg-white hover:border-rose-300 hover:bg-stone-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked()}
                        onChange={() => toggleBatchId(rec.id)}
                        aria-label={`${rec.name || rec.regNo || rec.id} को बैच Remand PDF के लिए चुनें`}
                        class="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-rose-700"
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
                          <span class="tabular-nums shrink-0 font-mono text-[11px] font-bold text-rose-800">
                            {rec.regNo || rec.id}
                          </span>
                        </div>
                        <div class="mt-0.5 truncate text-[11px] font-semibold text-stone-600">
                          पिता/पति: {rec.father || "-"} • {rec.panchayat}
                          {rec.village ? ` (${rec.village})` : ""}
                        </div>
                        <Show when={rec.rejectionReason || rec.remarks}>
                          {(reasonVal) => (
                            <div
                              class={`mt-0.5 truncate text-[10px] font-bold ${
                                isPlaceholderOrEligibleRemark(reasonVal())
                                  ? "text-amber-700"
                                  : "text-rose-700"
                              }`}
                            >
                              {isPlaceholderOrEligibleRemark(reasonVal())
                                ? `टिप्पणी: "${reasonVal()}" (अयोग्य कारण चुनें)`
                                : `कारण: ${reasonVal()}`}
                            </div>
                          )}
                        </Show>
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
                <div class="space-y-4 rounded-2xl border-2 border-rose-200 bg-white p-4 shadow-sm sm:p-5">
                  <div class="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-2">
                        <h3 class="min-w-0 truncate text-base font-extrabold text-stone-900">
                          {pv().data.beneficiaryName || "(नाम दर्ज नहीं)"}
                        </h3>
                        <span class="tabular-nums rounded-md bg-rose-100 px-2 py-0.5 font-mono text-xs font-extrabold text-rose-900">
                          {pv().data.benId}
                        </span>
                      </div>
                      <p class="mt-1 truncate text-xs font-semibold text-stone-500">
                        फ़ाइल नाम: <span class="font-mono text-stone-800">{pv().filename}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      data-ui="remand-download-pdf"
                      disabled={remandPdfGenerating()}
                      onClick={() =>
                        void generateIneligibleRemandPdf(pv().rec.id, optionalInputs())
                      }
                      class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-rose-700 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-800 disabled:cursor-wait disabled:opacity-65"
                    >
                      <Show
                        when={remandPdfGenerating()}
                        fallback={<FileDown size={15} class="shrink-0" aria-hidden="true" />}
                      >
                        <LoaderCircle size={15} class="shrink-0 animate-spin" aria-hidden="true" />
                      </Show>
                      <span>
                        {remandPdfGenerating()
                          ? "Remand PDF बन रहा..."
                          : "अयोग्य Remand PDF डाउनलोड"}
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
                        <MapPin size={12} class="shrink-0 text-rose-700" aria-hidden="true" />
                        <span>ग्राम पंचायत / ग्राम / प्राथमिकता क्रम</span>
                      </div>
                      <div class="mt-0.5 truncate font-extrabold text-stone-900">
                        {pv().data.panchayatHindi || "—"}
                        {pv().data.village ? ` • ${pv().data.village}` : ""}
                        {pv().data.priorityNo ? ` • क्रम: ${pv().data.priorityNo}` : ""}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:col-span-2">
                      <div class="text-[11px] font-bold text-emerald-800">सहायक एवं पर्यवेक्षक</div>
                      <div class="mt-0.5 truncate font-extrabold text-stone-900">
                        सहायक: {pv().data.sahayakName || "—"} • पर्यवेक्षक: {pv().data.supervisorName}
                      </div>
                    </div>
                    <div class="min-w-0 rounded-xl border border-rose-200 bg-rose-50/60 p-3 sm:col-span-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <label for={reasonSelectId} class="text-[11px] font-bold text-rose-800">
                          अयोग्यता कारण (18 मापदंड ड्रॉपडाउन — PDF में टिक व प्रिंट हेतु)
                        </label>
                        <Show
                          when={pv().data.showReason}
                          fallback={
                            <span class="rounded-md bg-stone-200 px-2 py-0.5 text-[10px] font-extrabold text-stone-700">
                              PDF में अयोग्य कारण OFF है
                            </span>
                          }
                        >
                          <Show
                            when={pv().data.matchedCriteria.length > 0}
                            fallback={
                              <Show
                                when={pv().data.ineligibleReason}
                                fallback={
                                  <span class="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                    {isPlaceholderOrEligibleRemark(
                                      pv().rec.rejectionReason || pv().rec.remarks,
                                    ) &&
                                    (pv().rec.rejectionReason || pv().rec.remarks)
                                      ? `पुराना रिमार्क "${pv().rec.rejectionReason || pv().rec.remarks}" — नीचे से सही कारण चुनें`
                                      : "अभी कोई कारण दर्ज नहीं — ड्रॉपडाउन से चुनें"}
                                  </span>
                                }
                              >
                                <span class="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-900">
                                  <Check size={11} class="shrink-0" aria-hidden="true" />
                                  <span>कस्टम कारण PDF में प्रिंट होगा</span>
                                </span>
                              </Show>
                            }
                          >
                            <span class="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                              <Check size={11} class="shrink-0" aria-hidden="true" />
                              <span>
                                मापदंड #{pv().data.matchedCriteria.join(", #")} PDF में टिक होगा
                              </span>
                            </span>
                          </Show>
                        </Show>
                      </div>

                      <div class="mt-2 space-y-2">
                        <select
                          id={reasonSelectId}
                          data-ui="remand-reason-select"
                          disabled={isReadOnly()}
                          value={
                            pv().data.matchedCriteria[0] ? String(pv().data.matchedCriteria[0]) : ""
                          }
                          onChange={(e) => {
                            const idxNum = Number(e.currentTarget.value);
                            if (!idxNum) return;
                            const chosen = REMAND_INELIGIBLE_CRITERIA[idxNum - 1];
                            if (!chosen) return;
                            setCustomReasonDraft(chosen);
                            saveRecordIneligibleReason(pv().rec.id, chosen);
                          }}
                          class="min-h-10 w-full min-w-0 cursor-pointer rounded-xl border border-rose-300 bg-white px-3 text-xs font-bold text-stone-900 focus:border-rose-700 focus:outline-none disabled:cursor-not-allowed disabled:bg-stone-100"
                        >
                          <option value="" selected={!pv().data.matchedCriteria[0]}>
                            -- 18 मापदंड में से अयोग्यता कारण चुनें --
                          </option>
                          <For each={REMAND_INELIGIBLE_CRITERIA}>
                            {(criterion, idx) => (
                              <option
                                value={String(idx() + 1)}
                                selected={pv().data.matchedCriteria[0] === idx() + 1}
                              >
                                {idx() + 1}. {criterion}
                              </option>
                            )}
                          </For>
                        </select>

                        <Show when={!isReadOnly()}>
                          <div class="flex flex-wrap items-center gap-1.5">
                            <label for={customReasonInputId} class="sr-only">
                              कस्टम अयोग्यता कारण लिखें या संपादित करें
                            </label>
                            <input
                              id={customReasonInputId}
                              data-ui="remand-reason-input"
                              type="text"
                              value={customReasonDraft()}
                              onInput={(e) => setCustomReasonDraft(e.currentTarget.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  saveRecordIneligibleReason(pv().rec.id, customReasonDraft());
                                }
                              }}
                              placeholder="या कस्टम कारण लिखें / सुधारें..."
                              class="min-h-9 min-w-0 flex-1 basis-52 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-900 focus:border-rose-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              data-ui="remand-reason-save"
                              onClick={() =>
                                saveRecordIneligibleReason(pv().rec.id, customReasonDraft())
                              }
                              class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-rose-700 px-3 text-[11px] font-extrabold text-white transition hover:bg-rose-800"
                            >
                              <Check size={12} class="shrink-0" aria-hidden="true" />
                              <span>कारण सेव</span>
                            </button>
                            <Show
                              when={selectedBatchInView().length > 1 && customReasonDraft().trim()}
                            >
                              <button
                                type="button"
                                data-ui="remand-reason-bulk-apply"
                                onClick={() =>
                                  void bulkSaveIneligibleReason(
                                    selectedBatchInView(),
                                    customReasonDraft(),
                                  )
                                }
                                class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-rose-400 bg-white px-2.5 text-[11px] font-extrabold text-rose-900 transition hover:bg-rose-100"
                              >
                                <span>चयनित ({selectedBatchInView().length}) पर लागू करें</span>
                              </button>
                            </Show>
                          </div>
                        </Show>
                      </div>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] font-bold text-stone-700">
                    <span>सक्रिय PDF नियंत्रण:</span>
                    <span
                      class={`rounded-md px-2 py-0.5 ${
                        pv().sigStatus.sahayakOn
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      सहायक: {pv().sigStatus.sahayakOn ? "ON ✓" : "OFF"}
                    </span>
                    <span
                      class={`rounded-md px-2 py-0.5 ${
                        pv().sigStatus.supOn
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      पर्यवेक्षक: {pv().sigStatus.supOn ? "ON ✓" : "OFF"}
                    </span>
                    <span
                      class={`rounded-md px-2 py-0.5 ${
                        pv().sigStatus.bdoOn
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      BDO: {pv().sigStatus.bdoOn ? "ON ✓" : "OFF"}
                    </span>
                    <span
                      class={`rounded-md px-2 py-0.5 ${
                        pv().sigStatus.ddcOn
                          ? "bg-purple-100 text-purple-900"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      DDC: {pv().sigStatus.ddcOn ? "ON ✓" : "OFF"}
                    </span>
                    <span
                      class={`rounded-md px-2 py-0.5 ${
                        pv().data.showReason
                          ? "bg-rose-100 text-rose-900"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      अयोग्य कारण: {pv().data.showReason ? "ON ✓" : "OFF"}
                    </span>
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

import { For, Show, createEffect, createMemo, createSignal, createUniqueId, onCleanup, onMount, type JSX } from "solid-js";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  CirclePause,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Compass,
  CreditCard,
  ExternalLink,
  FilePenLine,
  FileText,
  FileX2,
  Landmark,
  LoaderCircle,
  Pencil,
  Phone,
  PlaneTakeoff,
  Send,
  Sparkles,
  TriangleAlert,
  Undo2,
  Wheat,
  X,
} from "lucide-solid";
import {
  clearRecordJobCard,
  getVbgramgUrlForRecord,
  holdRecordFromDrda,
  openSanctionModal,
  portalState,
  releaseRecordFromHold,
  rollbackRecordFromDrda,
  saveRecordIneligibleReason,
  saveRecordJobCard,
  saveRecordKhataKhesra,
  sendRecordsToDrda,
  setDistrictSanctionFlag,
  toggleSelectionId,
  updateRecordStatus,
} from "@shared/db";
import {
  REASON_PRESETS,
  REMAND_INELIGIBLE_CRITERIA,
  getBeneficiaryStageInfo,
  getJobCardSuggestionsForRecord,
  getVillagePrefix,
  hasActualJobCard,
  hasKhataKhesraValue,
  isMasterUser,
  isPlaceholderOrEligibleRemark,
  isReadOnlyUser,
  isSuperMasterUser,
  normKey,
  resolveMatchedCriteriaIndices,
  showToast,
  validateJobCardCode,
  type BeneficiaryRecord,
  type BeneficiaryStageTone,
} from "@shared/lib";
import { ActivityHistoryBox } from "./ActivityHistoryBox";

const CARD_TONE_CLASSES: Record<
  BeneficiaryStageTone,
  { card: string; stageBox: string; stageBadge: string }
> = {
  emerald: {
    card: "border-emerald-300 border-l-emerald-600 bg-emerald-50/70 hover:border-emerald-400",
    stageBox: "border-emerald-300 bg-white/95 text-emerald-950",
    stageBadge: "bg-emerald-700 text-white",
  },
  purple: {
    card: "border-purple-300 border-l-purple-600 bg-purple-50/75 hover:border-purple-400",
    stageBox: "border-purple-300 bg-white/95 text-purple-950",
    stageBadge: "bg-purple-700 text-white",
  },
  orange: {
    card: "border-orange-300 border-l-orange-500 bg-orange-50/75 hover:border-orange-400",
    stageBox: "border-orange-300 bg-white/95 text-orange-950",
    stageBadge: "bg-orange-600 text-white",
  },
  sky: {
    card: "border-sky-300 border-l-sky-600 bg-sky-50/75 hover:border-sky-400",
    stageBox: "border-sky-300 bg-white/95 text-sky-950",
    stageBadge: "bg-sky-700 text-white",
  },
  amber: {
    card: "border-amber-300 border-l-amber-500 bg-amber-50/65 hover:border-amber-400",
    stageBox: "border-amber-300 bg-white/95 text-amber-950",
    stageBadge: "bg-amber-600 text-white",
  },
  rose: {
    card: "border-rose-300 border-l-rose-600 bg-rose-50/65 hover:border-rose-400",
    stageBox: "border-rose-300 bg-white/95 text-rose-950",
    stageBadge: "bg-rose-700 text-white",
  },
  indigo: {
    card: "border-indigo-300 border-l-indigo-600 bg-indigo-50/65 hover:border-indigo-400",
    stageBox: "border-indigo-300 bg-white/95 text-indigo-950",
    stageBadge: "bg-indigo-700 text-white",
  },
};

export interface BeneficiaryCardProps {
  record: BeneficiaryRecord;
  serialNo: number;
  isDrdaContext?: boolean;
  isNoKhataContext?: boolean;
  pdfBusy?: boolean;
  remandPdfBusy?: boolean;
  onPrintThreePageForm: (recId: string) => void;
  onDownloadIneligibleRemand?: (recId: string) => void;
}

export function BeneficiaryCard(props: BeneficiaryCardProps): JSX.Element {
  const r = () => props.record;
  const readOnly = () =>
    isReadOnlyUser(portalState.auth) ||
    (Boolean(props.isDrdaContext) && !isMasterUser(portalState.auth));
  const isMaster = () => isMasterUser(portalState.auth);
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const isPending = () => r().status === "pending";

  const hasJc = () => hasActualJobCard(r().jobCard);
  const prefObj = createMemo(() =>
    getVillagePrefix(
      r().panchayat,
      r().village,
      portalState.villageJobCardPrefixes,
      portalState.learnedVillagePrefixes,
      portalState.masterPanchayats,
    ),
  );
  const jcValidation = createMemo(() =>
    validateJobCardCode(
      r(),
      portalState.villageJobCardPrefixes,
      portalState.learnedVillagePrefixes,
      portalState.masterPanchayats,
    ),
  );
  const vbUrl = createMemo(() => getVbgramgUrlForRecord(r().panchayat, r().jobCard));

  const [draftRemarks, setDraftRemarks] = createSignal(r().remarks || "");
  const [jcInput, setJcInput] = createSignal(hasJc() ? r().jobCard : prefObj().prefix);
  const [khataInput, setKhataInput] = createSignal(r().khataKhesra || "");
  const khataQuickId = createUniqueId();
  const pendingIneligibleSelectId = createUniqueId();
  const pendingIneligibleInputId = createUniqueId();
  const verifiedIneligibleSelectId = createUniqueId();
  const verifiedIneligibleInputId = createUniqueId();
  const [ineligiblePickerOpen, setIneligiblePickerOpen] = createSignal(false);
  const [ineligibleCustomOpen, setIneligibleCustomOpen] = createSignal(false);
  const [ineligibleCustomDraft, setIneligibleCustomDraft] = createSignal(
    isPlaceholderOrEligibleRemark(r().rejectionReason || r().remarks)
      ? ""
      : r().rejectionReason || r().remarks || "",
  );
  const [dropdownOpen, setDropdownOpen] = createSignal(false);
  const [dropdownQuery, setDropdownQuery] = createSignal(r().name || "");
  let jcBoxRef: HTMLDivElement | undefined;
  let pendingIneligibleSelectRef: HTMLSelectElement | undefined;

  let prevRecId = r().id;
  let prevRemarks = r().remarks || "";
  let prevRejectionReason = r().rejectionReason || "";
  let prevJobCard = r().jobCard || "";
  let prevKhata = r().khataKhesra || "";

  createEffect(() => {
    const rec = r();
    const nextRem = rec.remarks || "";
    const nextRej = rec.rejectionReason || "";
    const nextJc = rec.jobCard || "";
    const nextKhata = rec.khataKhesra || "";
    if (rec.id !== prevRecId) {
      prevRecId = rec.id;
      prevRemarks = nextRem;
      prevRejectionReason = nextRej;
      prevJobCard = nextJc;
      prevKhata = nextKhata;
      setDraftRemarks(nextRem);
      setJcInput(hasActualJobCard(nextJc) ? nextJc : prefObj().prefix);
      setKhataInput(nextKhata);
      setDropdownQuery(rec.name || "");
      setIneligiblePickerOpen(false);
      setIneligibleCustomOpen(false);
      setIneligibleCustomDraft(
        isPlaceholderOrEligibleRemark(nextRej || nextRem) ? "" : nextRej || nextRem,
      );
      return;
    }
    const remChanged = nextRem !== prevRemarks;
    const rejChanged = nextRej !== prevRejectionReason;
    if (remChanged) {
      prevRemarks = nextRem;
      setDraftRemarks(nextRem);
    }
    if (rejChanged || remChanged) {
      prevRejectionReason = nextRej;
      setIneligibleCustomDraft(
        isPlaceholderOrEligibleRemark(nextRej || nextRem) ? "" : nextRej || nextRem,
      );
    }
    if (nextJc !== prevJobCard) {
      prevJobCard = nextJc;
      setJcInput(hasActualJobCard(nextJc) ? nextJc : prefObj().prefix);
      setDropdownQuery(rec.name || "");
    }
    if (nextKhata !== prevKhata) {
      prevKhata = nextKhata;
      setKhataInput(nextKhata);
    }
  });

  const currentIneligibleText = createMemo(() => {
    const rec = r();
    const raw = rec.rejectionReason || rec.remarks || "";
    return isPlaceholderOrEligibleRemark(raw) ? "" : raw;
  });

  const verifiedMatchedCriteria = createMemo(() =>
    resolveMatchedCriteriaIndices(currentIneligibleText()),
  );

  const pendingMatchedCriteria = createMemo(() =>
    resolveMatchedCriteriaIndices(draftRemarks()),
  );

  const handleMarkIneligibleClick = () => {
    const current = draftRemarks().trim();
    if (current && !isPlaceholderOrEligibleRemark(current) && pendingMatchedCriteria().length > 0) {
      updateRecordStatus(r().id, "ineligible", current);
      setIneligiblePickerOpen(false);
      return;
    }
    if (isPlaceholderOrEligibleRemark(current)) {
      setDraftRemarks("");
    }
    setIneligiblePickerOpen(true);
    queueMicrotask(() => {
      pendingIneligibleSelectRef?.focus();
    });
  };

  const confirmPendingIneligible = () => {
    const chosen = draftRemarks().trim();
    if (!chosen || isPlaceholderOrEligibleRemark(chosen)) {
      showToast("कृपया पहले 18 मापदंड में से अयोग्य कारण चुनें या लिखें", "warn");
      pendingIneligibleSelectRef?.focus();
      return;
    }
    setIneligiblePickerOpen(false);
    updateRecordStatus(r().id, "ineligible", chosen);
  };

  onMount(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownOpen() && jcBoxRef && !jcBoxRef.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    onCleanup(() => document.removeEventListener("click", onDocClick));
  });

  const suggestions = createMemo(() =>
    dropdownOpen()
      ? getJobCardSuggestionsForRecord(
          r(),
          portalState.jcDirectory,
          portalState.records,
          portalState.masterPanchayats,
          dropdownQuery(),
        )
      : [],
  );

  const isCheckedSanction = () => portalState.selectedSanctionIds.includes(r().id);
  const isCheckedRejection = () => portalState.selectedRejectionIds.includes(r().id);

  const grStatusUp = () => normKey(r().greenRedStatus);
  const stage = createMemo(() => getBeneficiaryStageInfo(r()));
  const toneStyles = () => CARD_TONE_CLASSES[stage().tone];

  const checklistPairs = createMemo(() =>
    [
      { lbl: "Geo Tagged", val: r().geoTagged },
      { lbl: "JC Mapped", val: r().jcMappedVerified },
      { lbl: "Aadhaar Seeding", val: r().aadhaarSeeding },
      { lbl: "VBGRAMG Match", val: r().aadhaarVbgramg },
      { lbl: "Not Dup (PMAYG)", val: r().aadhaarNotDup1 },
      { lbl: "Not Dup (PMAY)", val: r().aadhaarNotDup2 },
      { lbl: "e-KYC", val: r().eKycDone },
      { lbl: "AI Valid", val: r().aiValidation },
    ].filter((it) => Boolean(it.val)),
  );

  const pickJcOption = (val: string, keepFocus = false) => {
    setJcInput(val);
    if (!keepFocus) {
      setDropdownOpen(false);
    }
  };

  return (
    <article
      class={`rounded-2xl border-2 border-l-[5px] p-4 shadow-sm transition ${toneStyles().card}`}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="tabular-metrics rounded-lg bg-stone-800 px-2 py-0.5 text-[11px] font-extrabold text-white">
              #{props.serialNo}
            </span>
            <Show when={r().category}>
              <span class="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-extrabold text-stone-700">
                {r().category}
              </span>
            </Show>
            <Show when={r().priorityOrder}>
              <span class="tabular-metrics rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                Priority No.: {r().priorityOrder}
              </span>
            </Show>
            <h3 class="text-sm font-extrabold text-stone-900">
              {r().name || "(नाम उपलब्ध नहीं)"}
            </h3>
            <span class="font-mono text-[11px] font-semibold text-stone-500">
              {r().regNo || r().id}
            </span>

            <Show when={r().status === "eligible"}>
              <span class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                <Check size={11} strokeWidth={2.7} class="shrink-0" aria-hidden="true" />
                <span>योग्य</span>
              </span>
            </Show>
            <Show when={r().status === "ineligible"}>
              <span class="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
                <X size={11} strokeWidth={2.7} class="shrink-0" aria-hidden="true" />
                <span>अयोग्य</span>
              </span>
            </Show>
            <Show when={r().status === "migrated"}>
              <span class="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-800">
                <PlaneTakeoff size={11} class="shrink-0" aria-hidden="true" />
                <span>अस्थाई पलायन</span>
              </span>
            </Show>
            <Show when={r().status === "pending"}>
              <span class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                <Clock size={11} class="shrink-0" aria-hidden="true" />
                <span>लंबित</span>
              </span>
            </Show>

            <Show when={r().districtSanctioned}>
              <span class="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                <Landmark size={11} class="shrink-0" aria-hidden="true" />
                <span>जिला स्वीकृत</span>
              </span>
            </Show>
            <Show when={r().sentToDrda && !r().districtSanctioned}>
              <span class="inline-flex items-center gap-1 rounded-full border border-purple-300 bg-purple-100 px-2.5 py-0.5 text-[11px] font-extrabold text-purple-900">
                <Send size={11} class="shrink-0" aria-hidden="true" />
                <span>Sent to DRDA{r().drdaSentDate ? ` (${r().drdaSentDate})` : ""}</span>
              </span>
            </Show>
            <Show when={!r().sentToDrda && r().holdFromDrda}>
              <span class="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-2.5 py-0.5 text-[11px] font-extrabold text-orange-900">
                <CirclePause size={11} class="shrink-0" aria-hidden="true" />
                <span>Hold{r().holdReason ? `: ${r().holdReason}` : ""}</span>
              </span>
            </Show>
            <Show when={grStatusUp() === "GREEN"}>
              <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-900">
                <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                <span>Green</span>
              </span>
            </Show>
            <Show when={grStatusUp() === "RED"}>
              <span class="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-900">
                <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-full bg-rose-600" />
                <span>Red</span>
              </span>
            </Show>
            <Show when={r().updatedBy}>
              <span class="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                <Pencil size={10} class="shrink-0" aria-hidden="true" />
                <span>
                  अपडेट: {r().updatedBy}
                  {r().verifiedDate
                    ? ` (${r().verifiedDate}${r().updatedTime ? `, ${r().updatedTime}` : ""})`
                    : ""}
                </span>
              </span>
            </Show>
          </div>

          <div class="text-xs font-medium text-stone-600">
            पिता/पति: <strong class="text-stone-800">{r().father || "-"}</strong> •{" "}
            <strong class="text-emerald-900">{r().panchayat}</strong>
            {r().village ? ` (${r().village})` : ""}
            <Show when={r().mobile}>
              {" • "}
              <span class="inline-flex items-center gap-1 align-baseline">
                <Phone size={11} class="shrink-0 text-stone-500" aria-hidden="true" />
                <span>{r().mobile}</span>
              </span>
            </Show>
          </div>
          <Show
            when={
              r().aadhaarNo ||
              r().khataKhesra ||
              r().chauhaddiNorth ||
              r().chauhaddiSouth ||
              r().chauhaddiEast ||
              r().chauhaddiWest
            }
          >
            <div class="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-bold text-stone-700">
              <Show when={r().aadhaarNo}>
                <span class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-emerald-900">
                  <CreditCard size={11} class="shrink-0" aria-hidden="true" />
                  <span>आधार: {r().aadhaarNo}</span>
                </span>
              </Show>
              <Show when={hasKhataKhesraValue(r().khataKhesra)}>
                <span class="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-900">
                  <Wheat size={11} class="shrink-0" aria-hidden="true" />
                  <span>खाता/खेसरा: {r().khataKhesra}</span>
                </span>
              </Show>
              <Show
                when={
                  r().chauhaddiNorth ||
                  r().chauhaddiSouth ||
                  r().chauhaddiEast ||
                  r().chauhaddiWest
                }
              >
                <span class="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-950">
                  <Compass size={11} class="shrink-0" aria-hidden="true" />
                  <span>
                    चौहद्दी: उ-{r().chauhaddiNorth || "-"} / द-{r().chauhaddiSouth || "-"} / पू-
                    {r().chauhaddiEast || "-"} / प-{r().chauhaddiWest || "-"}
                  </span>
                </span>
              </Show>
            </div>
          </Show>
        </div>

        <Show when={props.isDrdaContext}>
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(props.pdfBusy)}
              onClick={() => props.onPrintThreePageForm(r().id)}
              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-purple-900 disabled:cursor-wait disabled:opacity-65"
            >
              <Show
                when={props.pdfBusy}
                fallback={<FileText size={13} class="shrink-0" aria-hidden="true" />}
              >
                <LoaderCircle size={13} class="shrink-0 animate-spin" aria-hidden="true" />
              </Show>
              <span>{props.pdfBusy ? "PDF बन रहा..." : "3-पेज फॉर्म PDF"}</span>
            </button>
            <Show when={isMaster()}>
              <button
                type="button"
                onClick={() => setDistrictSanctionFlag([r().id], true)}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
              >
                <Landmark size={13} class="shrink-0" aria-hidden="true" />
                <span>जिला स्वीकृत मार्क करें</span>
              </button>
            </Show>
            <Show when={isSuper()}>
              <button
                type="button"
                onClick={() => rollbackRecordFromDrda(r().id)}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-xs font-extrabold text-amber-950 transition hover:bg-amber-200"
              >
                <Undo2 size={13} class="shrink-0" aria-hidden="true" />
                <span>DRDA से वापस लाएं</span>
              </button>
            </Show>
          </div>
        </Show>

        <Show when={!props.isDrdaContext && !readOnly()}>
          <Show
            when={isPending()}
            fallback={
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openSanctionModal(r().id)}
                  class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-950 transition hover:bg-emerald-100"
                >
                  <ClipboardList size={13} class="shrink-0" aria-hidden="true" />
                  <span>आधार / चौहद्दी विवरण</span>
                </button>
                <Show when={r().status === "ineligible" && props.onDownloadIneligibleRemand}>
                  <button
                    type="button"
                    disabled={Boolean(props.remandPdfBusy)}
                    onClick={() => props.onDownloadIneligibleRemand?.(r().id)}
                    class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-800 disabled:cursor-wait disabled:opacity-65"
                  >
                    <Show
                      when={props.remandPdfBusy}
                      fallback={<FileText size={13} class="shrink-0" aria-hidden="true" />}
                    >
                      <LoaderCircle size={13} class="shrink-0 animate-spin" aria-hidden="true" />
                    </Show>
                    <span>{props.remandPdfBusy ? "PDF बन रहा..." : "अयोग्य Remand PDF"}</span>
                  </button>
                </Show>
                <Show when={r().districtSanctioned}>
                  <span class="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-extrabold text-white shadow-2xs">
                    <Landmark size={13} class="shrink-0" aria-hidden="true" />
                    <span>जिला से स्वीकृत</span>
                  </span>
                </Show>
                <Show
                  when={
                    !r().districtSanctioned &&
                    (r().status === "eligible" ||
                      (props.isNoKhataContext && r().holdFromDrda && !r().sentToDrda))
                  }
                >
                  <Show
                    when={r().sentToDrda}
                    fallback={
                      <Show
                        when={r().holdFromDrda}
                        fallback={
                          <>
                            <button
                              type="button"
                              onClick={() => void sendRecordsToDrda([r()])}
                              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-700 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-purple-800"
                            >
                              <Send size={13} class="shrink-0" aria-hidden="true" />
                              <span>Sent to DRDA</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => holdRecordFromDrda(r().id)}
                              class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 text-xs font-extrabold text-orange-900 transition hover:bg-orange-200"
                            >
                              <CirclePause size={13} class="shrink-0" aria-hidden="true" />
                              <span>Hold करें</span>
                            </button>
                          </>
                        }
                      >
                        <Show when={props.isNoKhataContext}>
                          <button
                            type="button"
                            onClick={() => void sendRecordsToDrda([r()])}
                            class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-700 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-purple-800"
                          >
                            <Send size={13} class="shrink-0" aria-hidden="true" />
                            <span>Sent to DRDA</span>
                          </button>
                        </Show>
                        <button
                          type="button"
                          onClick={() => releaseRecordFromHold(r().id)}
                          class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
                        >
                          <Undo2 size={13} class="shrink-0" aria-hidden="true" />
                          <span>सत्यापित में वापस लाएं</span>
                        </button>
                      </Show>
                    }
                  >
                    <span class="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-100 px-3 text-xs font-extrabold text-purple-900">
                      <Send size={13} class="shrink-0" aria-hidden="true" />
                      <span>DRDA भेजा जा चुका</span>
                    </span>
                    <Show when={props.isNoKhataContext && isSuper()}>
                      <button
                        type="button"
                        onClick={() => rollbackRecordFromDrda(r().id)}
                        class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-xs font-extrabold text-amber-950 transition hover:bg-amber-200"
                      >
                        <Undo2 size={13} class="shrink-0" aria-hidden="true" />
                        <span>DRDA से वापस लाएं</span>
                      </button>
                    </Show>
                  </Show>
                </Show>
                <Show when={!r().sentToDrda && !r().districtSanctioned}>
                  <button
                    type="button"
                    onClick={() => updateRecordStatus(r().id, "pending")}
                    class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-900 transition hover:bg-amber-200"
                  >
                    <Undo2 size={13} class="shrink-0" aria-hidden="true" />
                    <span>लंबित में भेजें</span>
                  </button>
                </Show>
              </div>
            }
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openSanctionModal(r().id, false, draftRemarks())}
                title="योग्य, अयोग्य या पलायन मार्क किए बिना आधार, मोबाइल, खाता-खेसरा व चौहद्दी विवरण भरें"
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-extrabold text-sky-900 transition hover:bg-sky-700 hover:text-white"
              >
                <FilePenLine size={13} class="shrink-0" aria-hidden="true" />
                <span>विवरण भरें</span>
              </button>
              <button
                type="button"
                onClick={() => updateRecordStatus(r().id, "eligible", draftRemarks())}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-700 hover:text-white"
              >
                <Check size={13} strokeWidth={2.6} class="shrink-0" aria-hidden="true" />
                <span>योग्य</span>
              </button>
              <button
                type="button"
                data-ui="mark-ineligible-btn"
                aria-expanded={ineligiblePickerOpen()}
                onClick={handleMarkIneligibleClick}
                class={`inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border px-3 text-xs font-extrabold transition ${
                  ineligiblePickerOpen()
                    ? "border-rose-700 bg-rose-700 text-white shadow-xs"
                    : "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-700 hover:text-white"
                }`}
              >
                <X size={13} strokeWidth={2.6} class="shrink-0" aria-hidden="true" />
                <span>अयोग्य</span>
              </button>
              <button
                type="button"
                onClick={() => updateRecordStatus(r().id, "migrated", draftRemarks())}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3 text-xs font-extrabold text-indigo-900 transition hover:bg-indigo-700 hover:text-white"
              >
                <PlaneTakeoff size={13} class="shrink-0" aria-hidden="true" />
                <span>पलायन</span>
              </button>
            </div>
          </Show>
        </Show>
      </div>

      <Show when={props.isNoKhataContext || stage().showKhataStageBanner}>
        <div
          class={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] shadow-2xs ${toneStyles().stageBox}`}
        >
          <div class="flex min-w-0 flex-wrap items-center gap-1.5">
            <span class="rounded-md border border-sky-300 bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-950">
              बिना खाता/खेसरा एंट्री
            </span>
            <span class="font-extrabold text-stone-700">वर्तमान स्टेज:</span>
            <span
              class={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${toneStyles().stageBadge}`}
            >
              <span>{stage().label}</span>
            </span>
            <Show when={stage().detail}>
              <span class="min-w-0 break-words text-[11px] font-semibold text-stone-700">
                ({stage().detail})
              </span>
            </Show>
          </div>
          <div class="flex flex-wrap items-center gap-1 text-[10px] font-extrabold">
            <span
              class={`rounded-md px-1.5 py-0.5 ${
                stage().key === "pending"
                  ? "bg-amber-200 text-amber-950 ring-1 ring-amber-400"
                  : "bg-emerald-100 text-emerald-900"
              }`}
            >
              {stage().key === "pending" ? "1. लंबित" : "1. योग्य ✓"}
            </span>
            <span aria-hidden="true" class="text-stone-400">
              →
            </span>
            <span
              class={`rounded-md px-1.5 py-0.5 ${
                stage().key === "hold"
                  ? "bg-orange-200 text-orange-950 ring-1 ring-orange-400"
                  : stage().key === "drda"
                    ? "bg-purple-200 text-purple-950 ring-1 ring-purple-400"
                    : stage().key === "sanctioned"
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-stone-100 text-stone-500"
              }`}
            >
              {stage().key === "hold" ? "2. Hold ⏸" : "2. DRDA"}
            </span>
            <span aria-hidden="true" class="text-stone-400">
              →
            </span>
            <span
              class={`rounded-md px-1.5 py-0.5 ${
                stage().key === "sanctioned"
                  ? "bg-emerald-700 text-white"
                  : "bg-stone-100 text-stone-500"
              }`}
            >
              3. जिला स्वीकृत
            </span>
          </div>
        </div>
      </Show>

      <div class="mt-3 space-y-2.5">
        <Show when={r().eligSanctionNote || checklistPairs().length > 0}>
          <div
            class={`rounded-xl border px-3 py-2 text-[11px] ${
              grStatusUp() === "GREEN"
                ? "border-emerald-300 bg-white/95"
                : grStatusUp() === "RED"
                  ? "border-rose-300 bg-white/95"
                  : "border-stone-200 bg-white/95"
            }`}
          >
            <Show when={r().eligSanctionNote}>
              <div
                class={`mb-1 flex items-center gap-1.5 font-extrabold ${
                  grStatusUp() === "GREEN" ? "text-emerald-900" : "text-rose-900"
                }`}
              >
                <BadgeCheck size={12} class="shrink-0" aria-hidden="true" />
                <span>Sanction Eligibility: {r().eligSanctionNote}</span>
              </div>
            </Show>
            <Show when={checklistPairs().length > 0}>
              <div class="flex flex-wrap gap-1.5">
                <For each={checklistPairs()}>
                  {(it) => {
                    const isYes = normKey(it.val) === "YES";
                    return (
                      <span
                        class={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                          isYes ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
                        }`}
                      >
                        {it.lbl}: {it.val}
                      </span>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </Show>

        <Show
          when={!readOnly()}
          fallback={
            <Show when={r().remarks}>
              <div class="rounded-xl border border-stone-200 bg-white/95 px-3 py-2 text-xs text-stone-700">
                <strong>टिप्पणी:</strong> {r().remarks}
              </div>
            </Show>
          }
        >
          <Show
            when={isPending()}
            fallback={
              <div class="space-y-2 rounded-xl border border-stone-200 bg-white/95 px-3 py-2 text-xs text-stone-700">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="min-w-0">
                    <strong>कारण / टिप्पणी:</strong>{" "}
                    <span>{r().rejectionReason || r().remarks || "-"}</span>
                    <Show when={r().verifiedDate}>
                      {" "}
                      • <span class="text-stone-500">तिथि: {r().verifiedDate}</span>
                    </Show>
                    <Show when={r().updatedBy}>
                      {" "}
                      •{" "}
                      <span class="rounded bg-emerald-100 px-1.5 py-0.5 font-extrabold text-emerald-950">
                        अपडेट द्वारा: {r().updatedBy}
                        {r().updatedTime ? ` (${r().updatedTime})` : ""}
                      </span>
                    </Show>
                  </div>
                  <Show when={r().status === "ineligible"}>
                    <Show
                      when={verifiedMatchedCriteria().length > 0}
                      fallback={
                        <Show
                          when={currentIneligibleText()}
                          fallback={
                            <span class="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                              <TriangleAlert size={11} class="shrink-0" aria-hidden="true" />
                              <span>18 मापदंड में से कारण चुनें</span>
                            </span>
                          }
                        >
                          <span class="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-900">
                            <Check size={11} class="shrink-0" aria-hidden="true" />
                            <span>कस्टम कारण दर्ज</span>
                          </span>
                        </Show>
                      }
                    >
                      <span class="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                        <Check size={11} class="shrink-0" aria-hidden="true" />
                        <span>
                          मापदंड #{verifiedMatchedCriteria().join(", #")} PDF में टिक होगा
                        </span>
                      </span>
                    </Show>
                  </Show>
                </div>

                <Show when={r().status === "ineligible"}>
                  <div class="space-y-2 border-t border-rose-100 pt-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <label
                        for={verifiedIneligibleSelectId}
                        class="shrink-0 text-[11px] font-extrabold text-rose-900"
                      >
                        18 अयोग्य कारण चुनें / बदलें:
                      </label>
                      <select
                        id={verifiedIneligibleSelectId}
                        data-ui="card-ineligible-reason-select"
                        value={
                          verifiedMatchedCriteria()[0]
                            ? String(verifiedMatchedCriteria()[0])
                            : ""
                        }
                        onChange={(e) => {
                          const idxNum = Number(e.currentTarget.value);
                          if (!idxNum) return;
                          const chosen = REMAND_INELIGIBLE_CRITERIA[idxNum - 1];
                          if (!chosen) return;
                          setIneligibleCustomDraft(chosen);
                          saveRecordIneligibleReason(r().id, chosen);
                        }}
                        class={`min-h-9 min-w-0 flex-1 basis-64 cursor-pointer rounded-xl border bg-white px-2.5 text-xs font-bold text-stone-900 focus:border-rose-700 focus:outline-none ${
                          currentIneligibleText()
                            ? "border-rose-300"
                            : "border-amber-400 bg-amber-50/50"
                        }`}
                      >
                        <option value="" selected={!verifiedMatchedCriteria()[0]}>
                          -- 18 मापदंड में से अयोग्यता कारण चुनें --
                        </option>
                        <For each={REMAND_INELIGIBLE_CRITERIA}>
                          {(criterion, idx) => (
                            <option
                              value={String(idx() + 1)}
                              selected={verifiedMatchedCriteria()[0] === idx() + 1}
                            >
                              {idx() + 1}. {criterion}
                            </option>
                          )}
                        </For>
                      </select>
                      <button
                        type="button"
                        onClick={() => setIneligibleCustomOpen((v) => !v)}
                        class="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-2.5 text-[11px] font-extrabold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-900"
                      >
                        <Pencil size={11} class="shrink-0" aria-hidden="true" />
                        <span>{ineligibleCustomOpen() ? "बंद करें" : "कस्टम कारण"}</span>
                      </button>
                    </div>

                    <Show when={ineligibleCustomOpen()}>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <label for={verifiedIneligibleInputId} class="sr-only">
                          कस्टम अयोग्यता कारण लिखें या बदलें
                        </label>
                        <input
                          id={verifiedIneligibleInputId}
                          type="text"
                          value={ineligibleCustomDraft()}
                          onInput={(e) => setIneligibleCustomDraft(e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              saveRecordIneligibleReason(r().id, ineligibleCustomDraft());
                              setIneligibleCustomOpen(false);
                            }
                          }}
                          placeholder="कस्टम अयोग्यता कारण लिखें या सुधारें..."
                          class="min-h-9 min-w-0 flex-1 basis-52 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-900 focus:border-rose-700 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            saveRecordIneligibleReason(r().id, ineligibleCustomDraft());
                            setIneligibleCustomOpen(false);
                          }}
                          class="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-rose-700 px-3 text-[11px] font-extrabold text-white transition hover:bg-rose-800"
                        >
                          <Check size={12} class="shrink-0" aria-hidden="true" />
                          <span>कारण सेव</span>
                        </button>
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>
            }
          >
            <div class="space-y-2">
              <Show when={ineligiblePickerOpen()}>
                <div class="space-y-2 rounded-xl border-2 border-rose-400 bg-rose-50/90 p-3 shadow-xs">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <label
                      for={pendingIneligibleSelectId}
                      class="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-950"
                    >
                      <FileX2 size={14} class="shrink-0 text-rose-700" aria-hidden="true" />
                      <span>अयोग्य मार्क करें — 18 मापदंड में से कारण चुनें</span>
                    </label>
                    <div class="flex items-center gap-1.5">
                      <Show when={pendingMatchedCriteria().length > 0}>
                        <span class="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                          <Check size={11} class="shrink-0" aria-hidden="true" />
                          <span>मापदंड #{pendingMatchedCriteria().join(", #")} चयनित</span>
                        </span>
                      </Show>
                      <button
                        type="button"
                        onClick={() => setIneligiblePickerOpen(false)}
                        class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 text-[11px] font-bold text-stone-700 hover:bg-stone-100"
                      >
                        <X size={12} class="shrink-0" aria-hidden="true" />
                        <span>रद्द</span>
                      </button>
                    </div>
                  </div>
                  <select
                    ref={pendingIneligibleSelectRef}
                    id={pendingIneligibleSelectId}
                    data-ui="pending-ineligible-reason-select"
                    value={
                      pendingMatchedCriteria()[0]
                        ? String(pendingMatchedCriteria()[0])
                        : ""
                    }
                    onChange={(e) => {
                      const idxNum = Number(e.currentTarget.value);
                      if (!idxNum) return;
                      const chosen = REMAND_INELIGIBLE_CRITERIA[idxNum - 1];
                      if (chosen) {
                        setDraftRemarks(chosen);
                      }
                    }}
                    class="min-h-10 w-full min-w-0 cursor-pointer rounded-xl border border-rose-300 bg-white px-2.5 text-xs font-bold text-stone-900 focus:border-rose-700 focus:outline-none"
                  >
                    <option value="" selected={!pendingMatchedCriteria()[0]}>
                      -- 18 मापदंड में से अयोग्यता कारण चुनें --
                    </option>
                    <For each={REMAND_INELIGIBLE_CRITERIA}>
                      {(criterion, idx) => (
                        <option
                          value={String(idx() + 1)}
                          selected={pendingMatchedCriteria()[0] === idx() + 1}
                        >
                          {idx() + 1}. {criterion}
                        </option>
                      )}
                    </For>
                  </select>
                  <div class="flex flex-wrap items-center gap-2">
                    <label for={pendingIneligibleInputId} class="sr-only">
                      चयनित या कस्टम अयोग्य कारण
                    </label>
                    <input
                      id={pendingIneligibleInputId}
                      type="text"
                      value={draftRemarks()}
                      onInput={(e) => setDraftRemarks(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          confirmPendingIneligible();
                        }
                      }}
                      placeholder="या कस्टम अयोग्य कारण लिखें..."
                      class="min-h-9 min-w-0 flex-1 basis-52 rounded-xl border border-rose-300 bg-white px-3 text-xs font-semibold text-stone-900 focus:border-rose-700 focus:outline-none"
                    />
                    <button
                      type="button"
                      data-ui="confirm-ineligible-btn"
                      onClick={confirmPendingIneligible}
                      class="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-800"
                    >
                      <Check size={13} strokeWidth={2.6} class="shrink-0" aria-hidden="true" />
                      <span>अयोग्य मार्क व सेव करें</span>
                    </button>
                  </div>
                </div>
              </Show>

              <input
                type="text"
                value={draftRemarks()}
                onInput={(e) => setDraftRemarks(e.currentTarget.value)}
                placeholder="सत्यापन कारण या टिप्पणी दर्ज करें..."
                class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium text-stone-900 focus:border-emerald-700 focus:outline-none"
              />
              <div class="flex flex-wrap gap-1.5">
                <For each={REASON_PRESETS}>
                  {(preset) => (
                    <button
                      type="button"
                      onClick={() => setDraftRemarks(preset)}
                      class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-900"
                    >
                      {preset}
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </Show>

        <Show when={r().status === "ineligible"}>
          <div
            class={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] text-stone-800 ${
              isCheckedRejection()
                ? "border-rose-500 bg-rose-100/90"
                : "border-rose-300 bg-white/95"
            }`}
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-400 bg-white px-2 py-0.5 text-[10px] font-extrabold text-rose-950 shadow-2xs">
                <input
                  type="checkbox"
                  checked={isCheckedRejection()}
                  onChange={() => toggleSelectionId("selectedRejectionIds", r().id)}
                  class="h-3.5 w-3.5 accent-rose-700"
                />
                <span>अस्वीकृति प्रपत्र हेतु चुनें</span>
              </label>
              <span class="inline-flex items-center gap-1 font-extrabold text-rose-950">
                <FileX2 size={12} class="shrink-0 text-rose-700" aria-hidden="true" />
                <span>अस्वीकृति प्रपत्र:</span>
              </span>
              <Show
                when={r().rejectionExported}
                fallback={
                  <span class="inline-flex items-center gap-1 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                    <Sparkles size={10} class="shrink-0" aria-hidden="true" />
                    <span>नया अयोग्य (अभी डाउनलोड नहीं)</span>
                  </span>
                }
              >
                <span class="inline-flex items-center gap-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                  <Check size={10} strokeWidth={2.7} class="shrink-0" aria-hidden="true" />
                  <span>अस्वीकृति प्रपत्र डाउनलोड हो चुका</span>
                </span>
              </Show>
            </div>
          </div>
        </Show>

        <Show
          when={
            props.isNoKhataContext ||
            r().detailsFilled ||
            r().status === "eligible" ||
            r().aadhaarNo ||
            r().chauhaddiNorth ||
            r().chauhaddiSouth ||
            r().chauhaddiEast ||
            r().chauhaddiWest ||
            r().khataKhesra
          }
        >
          <div
            class={`space-y-2 rounded-xl border px-3 py-2 text-[11px] text-stone-800 ${
              isCheckedSanction()
                ? "border-emerald-500 bg-emerald-100/90"
                : props.isNoKhataContext
                  ? "border-sky-300 bg-white/95"
                  : "border-emerald-300 bg-white/95"
            }`}
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-0.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <Show when={!r().districtSanctioned && (r().status === "eligible" || props.isNoKhataContext)}>
                    <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-400 bg-white px-2 py-0.5 text-[10px] font-extrabold text-emerald-950 shadow-2xs">
                      <input
                        type="checkbox"
                        checked={isCheckedSanction()}
                        onChange={() => toggleSelectionId("selectedSanctionIds", r().id)}
                        class="h-3.5 w-3.5 accent-emerald-700"
                      />
                      <span>प्रपत्र / DRDA हेतु चुनें</span>
                    </label>
                  </Show>
                  <span
                    class={`inline-flex items-center gap-1 font-extrabold ${
                      props.isNoKhataContext ? "text-sky-950" : "text-emerald-950"
                    }`}
                  >
                    <ClipboardCheck
                      size={12}
                      class={`shrink-0 ${props.isNoKhataContext ? "text-sky-700" : "text-emerald-700"}`}
                      aria-hidden="true"
                    />
                    <span>
                      {props.isNoKhataContext || r().status === "pending"
                        ? "विवरणी / प्रपत्र विवरण:"
                        : "स्वीकृति प्रपत्र विवरण:"}
                    </span>
                  </span>
                  <Show
                    when={r().sanctionExported}
                    fallback={
                      <Show when={r().status === "eligible"}>
                        <span class="inline-flex items-center gap-1 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                          <Sparkles size={10} class="shrink-0" aria-hidden="true" />
                          <span>नया (अभी डाउनलोड नहीं)</span>
                        </span>
                      </Show>
                    }
                  >
                    <span class="inline-flex items-center gap-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                      <Check size={10} strokeWidth={2.7} class="shrink-0" aria-hidden="true" />
                      <span>प्रपत्र डाउनलोड हो चुका</span>
                    </span>
                  </Show>
                  <Show when={r().priorityOrder}>
                    <span>
                      {" "}
                      • <strong>Priority No.:</strong> {r().priorityOrder}
                    </span>
                  </Show>
                  <Show
                    when={r().aadhaarNo}
                    fallback={
                      <span class="font-bold text-rose-700"> • आधार दर्ज नहीं</span>
                    }
                  >
                    <span>
                      {" "}
                      • <strong>आधार:</strong>{" "}
                      <span class="font-mono font-bold">{r().aadhaarNo}</span>
                    </span>
                  </Show>
                  <Show when={r().mobile}>
                    <span>
                      {" "}
                      • <strong>मोबाइल:</strong>{" "}
                      <span class="font-mono font-bold">{r().mobile}</span>
                    </span>
                  </Show>
                  <Show
                    when={hasKhataKhesraValue(r().khataKhesra)}
                    fallback={
                      <span class="font-extrabold text-sky-800"> • खाता/खेसरा दर्ज नहीं</span>
                    }
                  >
                    <span>
                      {" "}
                      • <strong>खाता/खेसरा:</strong> {r().khataKhesra}
                    </span>
                  </Show>
                </div>
                <Show
                  when={
                    r().chauhaddiNorth ||
                    r().chauhaddiSouth ||
                    r().chauhaddiEast ||
                    r().chauhaddiWest
                  }
                  fallback={
                    <div class="text-amber-800">चौहद्दी (उ०/द०/पू०/प०) अभी दर्ज नहीं</div>
                  }
                >
                  <div class="text-stone-700">
                    <strong>चौहद्दी:</strong> उ०- {r().chauhaddiNorth || "-"} | द०-{" "}
                    {r().chauhaddiSouth || "-"} | पू०- {r().chauhaddiEast || "-"} | प०-{" "}
                    {r().chauhaddiWest || "-"}
                  </div>
                </Show>
              </div>

              <Show when={!readOnly()}>
                <button
                  type="button"
                  onClick={() => openSanctionModal(r().id)}
                  class={`inline-flex cursor-pointer items-center gap-1 rounded-lg border bg-white px-2.5 py-1 text-[11px] font-extrabold shadow-xs ${
                    props.isNoKhataContext
                      ? "border-sky-400 text-sky-950 hover:bg-sky-100"
                      : "border-emerald-400 text-emerald-950 hover:bg-emerald-100"
                  }`}
                >
                  <Pencil size={11} class="shrink-0" aria-hidden="true" />
                  <span>{props.isNoKhataContext ? "विवरणी एडिट करें" : "आधार / चौहद्दी भरें"}</span>
                </button>
              </Show>
            </div>

            <Show when={props.isNoKhataContext && !readOnly()}>
              <div class="flex flex-wrap items-center gap-2 border-t border-sky-200/80 pt-2">
                <label
                  for={khataQuickId}
                  class="inline-flex items-center gap-1 text-xs font-extrabold text-sky-950"
                >
                  <Wheat size={13} class="shrink-0 text-sky-700" aria-hidden="true" />
                  <span>खाता / खेसरा दर्ज करें:</span>
                </label>
                <input
                  id={khataQuickId}
                  type="text"
                  value={khataInput()}
                  onInput={(e) => setKhataInput(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      saveRecordKhataKhesra(r().id, khataInput());
                    }
                  }}
                  placeholder="खाता- 12, खेसरा- 456"
                  class="min-h-9 min-w-0 flex-1 basis-48 rounded-xl border border-sky-300 bg-white px-3 text-xs font-bold text-stone-900 focus:border-sky-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => saveRecordKhataKhesra(r().id, khataInput())}
                  class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-sky-800"
                >
                  <Check size={13} strokeWidth={2.5} class="shrink-0" aria-hidden="true" />
                  <span>खाता/खेसरा सेव करें</span>
                </button>
              </div>
            </Show>
          </div>
        </Show>

        <Show
          when={!readOnly()}
          fallback={
            <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span class="font-bold text-stone-600">जॉब कार्ड नं.:</span>
              <Show
                when={hasJc()}
                fallback={
                  <span class="rounded-lg bg-stone-100 px-2.5 py-1 font-semibold text-stone-500">
                    अपडेट नहीं हुआ
                  </span>
                }
              >
                <span class="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono font-extrabold text-emerald-900">
                  {r().jobCard}
                </span>
              </Show>
              <a
                href={vbUrl()}
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-8 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                <ExternalLink size={12} class="shrink-0" aria-hidden="true" />
                <span>VB-G RAM G</span>
              </a>
              <Show when={!jcValidation().valid}>
                <span class="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-800">
                  <TriangleAlert size={11} class="shrink-0" aria-hidden="true" />
                  <span>{jcValidation().message}</span>
                </span>
              </Show>
            </div>
          }
        >
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <span class="text-xs font-bold text-stone-600">जॉब कार्ड नं.:</span>
            <div ref={jcBoxRef} class="relative min-w-[250px] max-w-sm flex-1">
              <div class="flex items-center">
                <input
                  type="text"
                  value={jcInput()}
                  onFocus={() => setDropdownOpen(true)}
                  onInput={(e) => setJcInput(e.currentTarget.value)}
                  placeholder="BH-07-004-... या नाम से खोजें"
                  class={`min-h-9 w-full rounded-l-xl border px-3 font-mono text-xs font-bold text-stone-900 focus:border-emerald-700 focus:outline-none ${
                    !jcValidation().valid
                      ? "border-rose-400 bg-rose-50"
                      : "border-stone-300 bg-white"
                  }`}
                />
                <button
                  type="button"
                  aria-label="जॉब कार्ड सूची से चुनें"
                  onClick={() => setDropdownOpen((v) => !v)}
                  class="flex min-h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-r-xl border border-l-0 border-stone-300 bg-stone-100 text-xs font-extrabold text-stone-700 hover:bg-stone-200"
                >
                  <ChevronDown size={14} class="shrink-0" aria-hidden="true" />
                </button>
              </div>

              <Show when={dropdownOpen()}>
                <div class="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-2xl border border-stone-300 bg-white shadow-2xl">
                  <div class="border-b border-stone-200 bg-stone-50 p-2">
                    <input
                      type="text"
                      value={dropdownQuery()}
                      onInput={(e) => setDropdownQuery(e.currentTarget.value)}
                      placeholder="लाभुक नाम, पिता/पति या जॉब कार्ड नंबर से खोजें..."
                      class="min-h-8 w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div class="max-h-56 overflow-y-auto">
                    <Show when={prefObj().isVillageExact}>
                      <button
                        type="button"
                        onClick={() => pickJcOption(prefObj().prefix, true)}
                        class="flex w-full cursor-pointer items-center justify-between border-b border-sky-100 bg-sky-50/80 px-3 py-2 text-left text-[11px] font-extrabold text-sky-900 hover:bg-sky-100"
                      >
                        <span class="inline-flex items-center gap-1">
                          <Sparkles size={12} class="shrink-0 text-sky-700" aria-hidden="true" />
                          <span>ग्राम कोड ऑटो-फिल: {prefObj().prefix}</span>
                        </span>
                        <span class="rounded bg-white px-1.5 py-0.5 text-[10px]">नंबर लिखें</span>
                      </button>
                    </Show>
                    <Show
                      when={suggestions().length > 0}
                      fallback={
                        <div class="px-3 py-3 text-[11px] font-medium text-stone-500">
                          {dropdownQuery()
                            ? "इस नाम, पिता/पति या नंबर से कोई जॉब कार्ड नहीं मिला — ऊपर बॉक्स में सीधे नंबर टाइप करके सेव करें।"
                            : "इस पंचायत की डायरेक्टरी में अभी कोई जॉब कार्ड नहीं मिला — सीधे ऊपर बॉक्स में नंबर टाइप करें।"}
                        </div>
                      }
                    >
                      <For each={suggestions()}>
                        {(it) => (
                          <button
                            type="button"
                            onClick={() => pickJcOption(it.jobCard)}
                            class="block w-full cursor-pointer border-b border-stone-100 px-3 py-2 text-left text-[11px] font-semibold text-stone-800 transition hover:bg-[#1d5fa7] hover:text-white"
                          >
                            {it.label}
                          </button>
                        )}
                      </For>
                    </Show>
                  </div>
                </div>
              </Show>
            </div>

            <button
              type="button"
              onClick={() => saveRecordJobCard(r().id, jcInput())}
              class="min-h-9 cursor-pointer rounded-xl bg-stone-900 px-3.5 text-xs font-extrabold text-white transition hover:bg-emerald-900"
            >
              सेव करें
            </button>
            <Show when={hasJc()}>
              <button
                type="button"
                aria-label="जॉब कार्ड हटाएं"
                onClick={() => clearRecordJobCard(r().id)}
                class="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <X size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </Show>
            <a
              href={vbUrl()}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-9 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
            >
              <ExternalLink size={12} class="shrink-0" aria-hidden="true" />
              <span>VB-G RAM G</span>
            </a>
            <Show when={!hasJc() && prefObj().isVillageExact}>
              <span class="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-extrabold text-sky-900">
                ग्राम कोड ऑटो-फिल
              </span>
            </Show>
            <Show when={!jcValidation().valid}>
              <span class="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-800">
                <TriangleAlert size={11} class="shrink-0" aria-hidden="true" />
                <span>{jcValidation().message}</span>
              </span>
            </Show>
          </div>
        </Show>
        <ActivityHistoryBox record={r()} />
      </div>
    </article>
  );
}

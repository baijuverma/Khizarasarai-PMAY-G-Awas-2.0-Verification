import { A } from "@solidjs/router";
import { For, Match, Show, Switch, createMemo, type JSX } from "solid-js";
import {
  CalendarCheck,
  CircleCheck,
  CirclePause,
  Compass,
  CreditCard,
  FileDown,
  FilePenLine,
  FileText,
  Landmark,
  LoaderCircle,
  Lock,
  PenTool,
  Phone,
  Send,
  SquareCheck,
  Undo2,
  Upload,
  Wheat,
} from "lucide-solid";
import {
  holdSelectedFromDrda,
  portalMetrics,
  portalState,
  releaseSelectedFromHold,
  returnSelectedToPending,
  rollbackSelectedFromDrda,
  saveStateToLocal,
  scheduleFirebaseMetaPush,
  sendRecordsToDrda,
  setDistrictSanctionFlag,
  setPortalState,
  setSelectionIds,
  toggleSelectionId,
} from "@shared/db";
import {
  PAGE_SIZE_CARDS,
  filterNoKhataBySubfilter,
  filterVerifiedBySubfilter,
  hasActualJobCard,
  hasKhataKhesraValue,
  isMasterUser,
  isSuperMasterUser,
  todayFormatted,
  type BeneficiaryRecord,
  type NoKhataSubfilter,
  type VerifiedSubfilter,
} from "@shared/lib";
import { BeneficiarySearchBar, PaginationBar } from "@shared/ui";
import { ActivityHistoryBox } from "./ActivityHistoryBox";
import { BeneficiaryCard } from "./BeneficiaryCard";

export interface BeneficiaryListsViewProps {
  pdfBusy?: boolean;
  regPdfBusy?: boolean;
  regBatchProgress?: { current: number; total: number } | null;
  regSahayakSigEnabled?: boolean;
  regBdoSigEnabled?: boolean;
  onToggleRegSahayakSig?: () => void;
  onToggleRegBdoSig?: () => void;
  remandPdfBusy?: boolean;
  remandBatchProgress?: { current: number; total: number } | null;
  onPrintThreePageForm: (recId: string) => void;
  onPrintSanctionedRegForm?: (recId: string) => void;
  onPrintBatchSanctionedRegForm?: (recIds: string[]) => void;
  onDownloadIneligibleRemand?: (recId: string) => void;
  onDownloadBatchIneligibleRemand?: (recIds: string[]) => void;
  onTriggerSanctionListExcel?: () => void;
}

export function BeneficiaryListsView(props: BeneficiaryListsViewProps): JSX.Element {
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const isMaster = () => isMasterUser(portalState.auth);

  const pendingList = () => portalMetrics().buckets.pendingList;
  const verifiedAll = () => portalMetrics().buckets.verifiedAll;
  const noKhataList = () => portalMetrics().buckets.noKhataList;
  const holdList = () => portalMetrics().buckets.holdList;
  const drdaList = () => portalMetrics().buckets.drdaList;
  const sanctionedList = () => portalMetrics().buckets.sanctionedList;

  const selectedSanctionedIdsInView = createMemo(() => {
    const visibleIds = new Set(sanctionedList().map((r) => r.id));
    return portalState.selectedSanctionedIds.filter((id) => visibleIds.has(id));
  });

  const noKhataFiltered = createMemo(() =>
    filterNoKhataBySubfilter(noKhataList(), portalState.noKhataSubfilter, sanctionedList()),
  );

  const noKhataSubCounts = () => portalMetrics().noKhataSubCounts;

  const verifiedFiltered = createMemo(() =>
    filterVerifiedBySubfilter(verifiedAll(), portalState.verifiedSubfilter),
  );

  const selectedRejectionIdsInView = createMemo(() => {
    const visibleIds = new Set(
      verifiedFiltered()
        .filter((r) => r.status === "ineligible")
        .map((r) => r.id),
    );
    return portalState.selectedRejectionIds.filter((id) => visibleIds.has(id));
  });

  const verifiedSubCounts = () => portalMetrics().verifiedSubCounts;

  const paginate = (
    list: BeneficiaryRecord[],
    pageKey: "pending" | "verified" | "noKhata" | "hold" | "drda" | "sanctioned",
  ) => {
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE_CARDS));
    const page = Math.min(Math.max(1, portalState.pages[pageKey]), totalPages);
    const start = (page - 1) * PAGE_SIZE_CARDS;
    return {
      page,
      start,
      items: list.slice(start, start + PAGE_SIZE_CARDS),
    };
  };

  const pendingPage = createMemo(() => paginate(pendingList(), "pending"));
  const verifiedPage = createMemo(() => paginate(verifiedFiltered(), "verified"));
  const noKhataPage = createMemo(() => paginate(noKhataFiltered(), "noKhata"));
  const holdPage = createMemo(() => paginate(holdList(), "hold"));
  const drdaPage = createMemo(() => paginate(drdaList(), "drda"));
  const sanctionedPage = createMemo(() => paginate(sanctionedList(), "sanctioned"));

  const selectAllVisible = (list: BeneficiaryRecord[], target: "sanction" | "rejection") => {
    if (target === "sanction") {
      setSelectionIds(
        "selectedSanctionIds",
        list.map((r) => r.id),
      );
    } else {
      setSelectionIds(
        "selectedRejectionIds",
        list.map((r) => r.id),
      );
    }
  };

  const sendSelectedToDrda = () => {
    const sel = new Set(portalState.selectedSanctionIds);
    const targets = verifiedFiltered().filter((r) => r.status === "eligible" && sel.has(r.id));
    void sendRecordsToDrda(targets);
  };

  const sendNoKhataSelectedToDrda = () => {
    const sel = new Set(portalState.selectedSanctionIds);
    const targets = noKhataFiltered().filter((r) => sel.has(r.id));
    void sendRecordsToDrda(targets);
  };

  const selectNoKhataSubfilter = (subfilter: NoKhataSubfilter) => {
    setPortalState("noKhataSubfilter", subfilter);
    setPortalState("pages", "noKhata", 1);
  };

  const noKhataSubfilterTabs: Array<{
    key: NoKhataSubfilter;
    visible?: () => boolean;
    label: () => string;
  }> = [
    { key: "all", label: () => `सभी (${noKhataSubCounts().all})` },
    { key: "eligible", label: () => `योग्य - खाता बाकी (${noKhataSubCounts().eligible})` },
    { key: "hold_drda", label: () => `Hold / DRDA (${noKhataSubCounts().holdDrda})` },
    {
      key: "sanctioned_no_khata",
      visible: () => noKhataSubCounts().sanctionedNoKhata > 0,
      label: () => `जिला स्वीकृत - बिना खाता (${noKhataSubCounts().sanctionedNoKhata})`,
    },
  ];

  const markDrdaSelectedAsSanctioned = () => {
    const sel = new Set(portalState.selectedSanctionIds);
    const ids = drdaList()
      .filter((r) => sel.has(r.id))
      .map((r) => r.id);
    if (ids.length > 0) {
      setDistrictSanctionFlag(ids, true);
      setSelectionIds("selectedSanctionIds", []);
    }
  };

  const subfilterTabs: Array<{
    key: VerifiedSubfilter;
    icon?: () => JSX.Element;
    label: () => string;
  }> = [
    { key: "all", label: () => `सभी (${verifiedSubCounts().all})` },
    { key: "eligible", label: () => `केवल योग्य (${verifiedSubCounts().eligible})` },
    {
      key: "today_eligible",
      icon: () => <CalendarCheck size={12} class="shrink-0" aria-hidden="true" />,
      label: () => `आज के योग्य (${verifiedSubCounts().todayEligible})`,
    },
    { key: "ineligible", label: () => `केवल अयोग्य (${verifiedSubCounts().ineligible})` },
    {
      key: "today_ineligible",
      icon: () => <CalendarCheck size={12} class="shrink-0" aria-hidden="true" />,
      label: () => `आज के अयोग्य (${verifiedSubCounts().todayIneligible})`,
    },
    { key: "migrated", label: () => `अस्थाई पलायन (${verifiedSubCounts().migrated})` },
  ];

  return (
    <Switch>
      <Match when={portalState.activeTab === "pending"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
                <h2 class="text-sm font-extrabold text-amber-950">
                  लंबित लाभुक सूची (Pending Verification)
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-amber-900 shadow-sm">
                  {pendingList().length}
                </span>
              </div>
              <PaginationBar
                currentPage={pendingPage().page}
                totalItems={pendingList().length}
                pageSize={PAGE_SIZE_CARDS}
                onPageChange={(p) => setPortalState("pages", "pending", p)}
              />
            </div>
            <BeneficiarySearchBar />
          </div>

          <Show
            when={pendingPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                कोई लंबित लाभुक नहीं मिला
              </div>
            }
          >
            <div class="space-y-3">
              <For each={pendingPage().items}>
                {(rec, idx) => (
                  <BeneficiaryCard
                    record={rec}
                    serialNo={pendingPage().start + idx() + 1}
                    pdfBusy={props.pdfBusy}
                    onPrintThreePageForm={props.onPrintThreePageForm}
                  />
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={pendingPage().page}
              totalItems={pendingList().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "pending", p)}
            />
          </div>
        </section>
      </Match>

      <Match when={portalState.activeTab === "verified"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" />
                <h2 class="text-sm font-extrabold text-emerald-950">
                  सत्यापित सूची (Submitted: योग्य / अयोग्य / अस्थाई पलायन)
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-emerald-900 shadow-sm">
                  {verifiedFiltered().length}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <For each={subfilterTabs}>
                  {(tab) => (
                    <button
                      type="button"
                      onClick={() => {
                        setPortalState("verifiedSubfilter", tab.key);
                        setPortalState("pages", "verified", 1);
                      }}
                      class={`inline-flex min-h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold transition ${
                        portalState.verifiedSubfilter === tab.key
                          ? "bg-emerald-800 text-white shadow-sm"
                          : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      {tab.icon?.()}
                      <span>{tab.label()}</span>
                    </button>
                  )}
                </For>
              </div>
            </div>
            <BeneficiarySearchBar />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 font-extrabold text-stone-700">
                <SquareCheck size={14} class="shrink-0 text-stone-600" aria-hidden="true" />
                <span>प्रपत्र प्रिंट/Excel चयन:</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  selectAllVisible(
                    verifiedFiltered().filter((r) => r.status === "eligible"),
                    "sanction",
                  )
                }
                class="cursor-pointer rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                सभी फ़िल्टर किए योग्य चुनें
              </button>
              <button
                type="button"
                onClick={() =>
                  selectAllVisible(
                    verifiedFiltered().filter(
                      (r) => r.status === "eligible" && r.verifiedDate === todayFormatted(),
                    ),
                    "sanction",
                  )
                }
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
              >
                <CalendarCheck size={12} class="shrink-0" aria-hidden="true" />
                <span>आज के योग्य चुनें</span>
              </button>
              <button
                type="button"
                onClick={sendSelectedToDrda}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-purple-700 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-purple-800"
              >
                <Send size={12} class="shrink-0" aria-hidden="true" />
                <span>चयनित को Sent to DRDA भेजें</span>
              </button>
              <button
                type="button"
                onClick={() => void holdSelectedFromDrda()}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-orange-400 bg-orange-50 px-3 py-1 text-[11px] font-extrabold text-orange-950 hover:bg-orange-100"
              >
                <CirclePause size={12} class="shrink-0" aria-hidden="true" />
                <span>चयनित को Hold में भेजें</span>
              </button>
              <button
                type="button"
                onClick={() => void returnSelectedToPending()}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
              >
                <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                <span>चयनित को लंबित में भेजें</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  selectAllVisible(
                    verifiedFiltered().filter((r) => r.status === "ineligible"),
                    "rejection",
                  )
                }
                class="cursor-pointer rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-900 hover:bg-rose-100"
              >
                सभी फ़िल्टर किए अयोग्य चुनें
              </button>
              <button
                type="button"
                onClick={() =>
                  selectAllVisible(
                    verifiedFiltered().filter(
                      (r) => r.status === "ineligible" && r.verifiedDate === todayFormatted(),
                    ),
                    "rejection",
                  )
                }
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-pink-300 bg-pink-50 px-2.5 py-1 text-[11px] font-extrabold text-pink-900 hover:bg-pink-100"
              >
                <CalendarCheck size={12} class="shrink-0" aria-hidden="true" />
                <span>आज के अयोग्य चुनें</span>
              </button>
              <Show when={props.onDownloadBatchIneligibleRemand}>
                <button
                  type="button"
                  disabled={
                    Boolean(props.remandPdfBusy) || selectedRejectionIdsInView().length === 0
                  }
                  onClick={() =>
                    props.onDownloadBatchIneligibleRemand?.(selectedRejectionIdsInView())
                  }
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-800 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-rose-900 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                >
                  <Show
                    when={props.remandPdfBusy && props.remandBatchProgress}
                    fallback={<FileDown size={12} class="shrink-0" aria-hidden="true" />}
                  >
                    <LoaderCircle size={12} class="shrink-0 animate-spin" aria-hidden="true" />
                  </Show>
                  <span class="tabular-metrics">
                    {props.remandPdfBusy && props.remandBatchProgress
                      ? `Remand PDF (${props.remandBatchProgress.current}/${props.remandBatchProgress.total})...`
                      : `चयनित अलग-अलग Remand PDF (${selectedRejectionIdsInView().length})`}
                  </span>
                </button>
                <A
                  href="/ineligible-remand"
                  class="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-900 transition hover:bg-rose-100"
                >
                  <FileText size={12} class="shrink-0" aria-hidden="true" />
                  <span>Remand फ़ॉर्म पेज</span>
                </A>
              </Show>
              <button
                type="button"
                onClick={() => {
                  setSelectionIds("selectedSanctionIds", []);
                  setSelectionIds("selectedRejectionIds", []);
                }}
                class="cursor-pointer rounded-lg border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-200"
              >
                चयन हटाएं
              </button>
            </div>
            <span class="tabular-metrics font-extrabold text-emerald-900">
              प्रपत्र हेतु चयनित: योग्य ({portalState.selectedSanctionIds.length}) | अयोग्य (
              {portalState.selectedRejectionIds.length})
            </span>
          </div>

          <Show
            when={
              isSuper() &&
              (portalState.verifiedSubfilter === "ineligible" ||
                portalState.verifiedSubfilter === "today_ineligible")
            }
          >
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-white px-4 py-2 text-xs">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="inline-flex items-center gap-1.5 font-extrabold text-rose-950">
                  <PenTool size={13} class="shrink-0 text-rose-700" aria-hidden="true" />
                  <span>Remand PDF Sign नियंत्रण (मास्टर):</span>
                </span>
                <button
                  type="button"
                  aria-pressed={Boolean(portalState.enableDigitalSignatures)}
                  onClick={() => {
                    setPortalState("enableDigitalSignatures", !portalState.enableDigitalSignatures);
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                    portalState.enableDigitalSignatures
                      ? "border-indigo-700 bg-indigo-700 text-white"
                      : "border-rose-300 bg-rose-50 text-rose-800"
                  }`}
                >
                  <span>मास्टर: {portalState.enableDigitalSignatures ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={portalState.enableSahayakSignature !== false}
                  onClick={() => {
                    setPortalState(
                      "enableSahayakSignature",
                      portalState.enableSahayakSignature === false,
                    );
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                    portalState.enableSahayakSignature !== false
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-stone-300 bg-stone-50 text-stone-700"
                  }`}
                >
                  <span>सहायक: {portalState.enableSahayakSignature !== false ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={portalState.enableSupervisorSignature !== false}
                  onClick={() => {
                    setPortalState(
                      "enableSupervisorSignature",
                      portalState.enableSupervisorSignature === false,
                    );
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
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
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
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
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                    portalState.enableDdcSignature !== false
                      ? "border-purple-700 bg-purple-700 text-white"
                      : "border-stone-300 bg-stone-50 text-stone-700"
                  }`}
                >
                  <span>DDC (गया): {portalState.enableDdcSignature !== false ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={portalState.enableRemandReason !== false}
                  onClick={() => {
                    setPortalState("enableRemandReason", portalState.enableRemandReason === false);
                    saveStateToLocal();
                    scheduleFirebaseMetaPush();
                  }}
                  class={`inline-flex min-h-8 cursor-pointer items-center rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                    portalState.enableRemandReason !== false
                      ? "border-rose-700 bg-rose-700 text-white"
                      : "border-stone-300 bg-stone-50 text-stone-700"
                  }`}
                >
                  <span>अयोग्य कारण: {portalState.enableRemandReason !== false ? "ON" : "OFF"}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPortalState("setupModalOpen", true)}
                class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 text-[11px] font-extrabold text-indigo-950 hover:bg-indigo-100"
              >
                <span>Sign अपलोड / व्यक्तिगत सहायक ON-OFF</span>
              </button>
            </div>
          </Show>

          <Show
            when={verifiedPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                इस श्रेणी में कोई सत्यापित रिकॉर्ड नहीं मिला
              </div>
            }
          >
            <div class="space-y-3">
              <For each={verifiedPage().items}>
                {(rec, idx) => (
                  <BeneficiaryCard
                    record={rec}
                    serialNo={verifiedPage().start + idx() + 1}
                    pdfBusy={props.pdfBusy}
                    remandPdfBusy={props.remandPdfBusy}
                    onPrintThreePageForm={props.onPrintThreePageForm}
                    onDownloadIneligibleRemand={props.onDownloadIneligibleRemand}
                  />
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={verifiedPage().page}
              totalItems={verifiedFiltered().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "verified", p)}
            />
          </div>
        </section>
      </Match>

      <Match when={portalState.activeTab === "noKhata"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-600" />
                <h2 class="inline-flex items-center gap-1.5 text-sm font-extrabold text-sky-950">
                  <FilePenLine size={15} class="shrink-0 text-sky-700" aria-hidden="true" />
                  <span>बिना खाता/खेसरा के (लंबित व जिला से स्वीकृत को छोड़कर — खाता/खेसरा बाकी)</span>
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-sky-900 shadow-sm">
                  {noKhataFiltered().length}
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <For each={noKhataSubfilterTabs}>
                  {(tab) => (
                    <Show when={!tab.visible || tab.visible()}>
                      <button
                        type="button"
                        onClick={() => selectNoKhataSubfilter(tab.key)}
                        class={`inline-flex min-h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold transition ${
                          portalState.noKhataSubfilter === tab.key
                            ? "bg-sky-800 text-white shadow-sm"
                            : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                        }`}
                      >
                        <span>{tab.label()}</span>
                      </button>
                    </Show>
                  )}
                </For>
              </div>
            </div>
            <BeneficiarySearchBar />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-white px-4 py-2.5 text-xs">
            <div class="text-[11px] font-semibold text-sky-900">
              बिना खाता/खेसरा वाले लाभुक <strong>योग्य</strong> सूची में नहीं दिखते — वे यहाँ रहते हैं। आप यहीं से
              सीधे <strong>Sent to DRDA</strong> या <strong>Hold</strong> कर सकते हैं (DRDA/Hold में जाने
              पर भी बिना खाता वाले काउंट व उनकी वर्तमान स्टेज यहाँ दिखेगी; जिला स्वीकृति केवल{" "}
              <strong>Sent to DRDA</strong> सूची से होगी)। खाता/खेसरा सेव करते ही वे इस सूची से स्वतः हटकर{" "}
              <strong>योग्य</strong> में चले जाएंगे।
            </div>
            <div class="tabular-metrics flex flex-wrap items-center gap-2 font-extrabold text-sky-950">
              <button
                type="button"
                aria-pressed={portalState.noKhataSubfilter === "eligible"}
                onClick={() => selectNoKhataSubfilter("eligible")}
                class={`inline-flex min-h-7 cursor-pointer items-center rounded-full border px-3 py-1 text-[11px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700 ${
                  portalState.noKhataSubfilter === "eligible"
                    ? "border-emerald-800 bg-emerald-700 text-white shadow-xs ring-2 ring-emerald-500/25"
                    : "border-emerald-300 bg-emerald-100 text-emerald-950 hover:bg-emerald-200"
                }`}
              >
                योग्य (खाता बाकी): {noKhataSubCounts().eligible}
              </button>
              <button
                type="button"
                aria-pressed={portalState.noKhataSubfilter === "hold_drda"}
                onClick={() => selectNoKhataSubfilter("hold_drda")}
                class={`inline-flex min-h-7 cursor-pointer items-center rounded-full border px-3 py-1 text-[11px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-purple-700 ${
                  portalState.noKhataSubfilter === "hold_drda"
                    ? "border-purple-800 bg-purple-700 text-white shadow-xs ring-2 ring-purple-500/25"
                    : "border-purple-300 bg-purple-100 text-purple-950 hover:bg-purple-200"
                }`}
              >
                Hold / DRDA: {noKhataSubCounts().holdDrda}
              </button>
              <Show when={noKhataSubCounts().sanctionedNoKhata > 0}>
                <button
                  type="button"
                  aria-pressed={portalState.noKhataSubfilter === "sanctioned_no_khata"}
                  onClick={() => selectNoKhataSubfilter("sanctioned_no_khata")}
                  class={`inline-flex min-h-7 cursor-pointer items-center rounded-full border px-3 py-1 text-[11px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-stone-700 ${
                    portalState.noKhataSubfilter === "sanctioned_no_khata"
                      ? "border-stone-900 bg-stone-800 text-white shadow-xs ring-2 ring-stone-500/25"
                      : "border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200"
                  }`}
                >
                  जिला स्वीकृत (बिना खाता): {noKhataSubCounts().sanctionedNoKhata}
                </button>
              </Show>
            </div>
          </div>

          <Show when={portalState.noKhataSubfilter !== "sanctioned_no_khata"}>
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-white px-4 py-2.5 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center gap-1.5 font-extrabold text-sky-950">
                  <SquareCheck size={14} class="shrink-0 text-sky-700" aria-hidden="true" />
                  <span>बल्क एक्शन:</span>
                </span>
                <button
                  type="button"
                  onClick={() => selectAllVisible(noKhataFiltered(), "sanction")}
                  class="cursor-pointer rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-950 hover:bg-sky-100"
                >
                  सभी फ़िल्टर किए चुनें
                </button>
                <button
                  type="button"
                  onClick={sendNoKhataSelectedToDrda}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-purple-700 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-purple-800"
                >
                  <Send size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित को Sent to DRDA भेजें</span>
                </button>
                <button
                  type="button"
                  onClick={() => void holdSelectedFromDrda()}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-orange-400 bg-orange-50 px-3 py-1 text-[11px] font-extrabold text-orange-950 hover:bg-orange-100"
                >
                  <CirclePause size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित को Hold में भेजें</span>
                </button>
                <button
                  type="button"
                  onClick={() => void returnSelectedToPending()}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
                >
                  <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित को लंबित में भेजें</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionIds("selectedSanctionIds", [])}
                  class="cursor-pointer rounded-lg border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-200"
                >
                  चयन हटाएं
                </button>
              </div>
              <span class="tabular-metrics font-extrabold text-sky-950">
                चयनित:{" "}
                {
                  noKhataFiltered().filter((r) => portalState.selectedSanctionIds.includes(r.id))
                    .length
                }
              </span>
            </div>
          </Show>

          <Show
            when={noKhataPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                इस श्रेणी में बिना खाता/खेसरा वाले कोई लाभुक नहीं मिले
              </div>
            }
          >
            <div class="space-y-3">
              <For each={noKhataPage().items}>
                {(rec, idx) => (
                  <BeneficiaryCard
                    record={rec}
                    serialNo={noKhataPage().start + idx() + 1}
                    isNoKhataContext
                    pdfBusy={props.pdfBusy}
                    onPrintThreePageForm={props.onPrintThreePageForm}
                  />
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={noKhataPage().page}
              totalItems={noKhataFiltered().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "noKhata", p)}
            />
          </div>
        </section>
      </Match>

      <Match when={portalState.activeTab === "hold"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/80 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-orange-600" />
                <h2 class="inline-flex items-center gap-1.5 text-sm font-extrabold text-orange-950">
                  <CirclePause size={15} class="shrink-0 text-orange-700" aria-hidden="true" />
                  <span>Hold / रोका गया (8-पॉइंट इश्यू या अन्य कारण से DRDA हेतु रोके गए लाभुक)</span>
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-orange-900 shadow-sm">
                  {holdList().length}
                </span>
              </div>
              <PaginationBar
                currentPage={holdPage().page}
                totalItems={holdList().length}
                pageSize={PAGE_SIZE_CARDS}
                onPageChange={(p) => setPortalState("pages", "hold", p)}
              />
            </div>
            <BeneficiarySearchBar />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-white px-4 py-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 font-extrabold text-orange-950">
                <SquareCheck size={14} class="shrink-0 text-orange-700" aria-hidden="true" />
                <span>Hold बल्क चयन:</span>
              </span>
              <button
                type="button"
                onClick={() => selectAllVisible(holdList(), "sanction")}
                class="cursor-pointer rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-extrabold text-orange-950 hover:bg-orange-100"
              >
                सभी फ़िल्टर किए Hold लाभुक चुनें
              </button>
              <button
                type="button"
                onClick={() => void releaseSelectedFromHold()}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-800"
              >
                <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                <span>चयनित को सत्यापित में वापस लाएं</span>
              </button>
              <button
                type="button"
                onClick={() => void returnSelectedToPending()}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
              >
                <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                <span>चयनित को लंबित में भेजें</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectionIds("selectedSanctionIds", [])}
                class="cursor-pointer rounded-lg border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-200"
              >
                चयन हटाएं
              </button>
            </div>
            <span class="tabular-metrics font-extrabold text-orange-950">
              प्रपत्र हेतु चयनित:{" "}
              {holdList().filter((r) => portalState.selectedSanctionIds.includes(r.id)).length}
            </span>
          </div>

          <Show
            when={holdPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                अभी कोई लाभुक Hold / रोका गया सूची में नहीं है
              </div>
            }
          >
            <div class="space-y-3">
              <For each={holdPage().items}>
                {(rec, idx) => (
                  <BeneficiaryCard
                    record={rec}
                    serialNo={holdPage().start + idx() + 1}
                    pdfBusy={props.pdfBusy}
                    onPrintThreePageForm={props.onPrintThreePageForm}
                  />
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={holdPage().page}
              totalItems={holdList().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "hold", p)}
            />
          </div>
        </section>
      </Match>

      <Match when={portalState.activeTab === "drda"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/80 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-purple-600" />
                <h2 class="inline-flex items-center gap-1.5 text-sm font-extrabold text-purple-950">
                  <Send size={15} class="shrink-0 text-purple-700" aria-hidden="true" />
                  <span>Sent to DRDA (जिला ग्रामीण विकास अभिकरण को प्रेषित सूची)</span>
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-purple-900 shadow-sm">
                  {drdaList().length}
                </span>
                <Show when={!isSuper()}>
                  <span class="inline-flex items-center gap-1 rounded-full border border-purple-300 bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-purple-800">
                    <Lock size={11} class="shrink-0" aria-hidden="true" />
                    <span>सहायक लॉगिन: केवल देखने एवं 3-पेज फॉर्म PDF डाउनलोड हेतु</span>
                  </span>
                </Show>
              </div>
              <PaginationBar
                currentPage={drdaPage().page}
                totalItems={drdaList().length}
                pageSize={PAGE_SIZE_CARDS}
                onPageChange={(p) => setPortalState("pages", "drda", p)}
              />
            </div>
            <BeneficiarySearchBar />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-200 bg-white px-4 py-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 font-extrabold text-purple-900">
                <SquareCheck size={14} class="shrink-0 text-purple-700" aria-hidden="true" />
                <span>प्रपत्र / Excel चयन (DRDA):</span>
              </span>
              <button
                type="button"
                onClick={() => selectAllVisible(drdaList(), "sanction")}
                class="cursor-pointer rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-[11px] font-extrabold text-purple-900 hover:bg-purple-100"
              >
                सभी फ़िल्टर किए DRDA लाभुक चुनें
              </button>
              <Show when={isMaster()}>
                <button
                  type="button"
                  onClick={markDrdaSelectedAsSanctioned}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-emerald-800"
                >
                  <Landmark size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित को जिला स्वीकृत मार्क करें</span>
                </button>
              </Show>
              <Show when={isSuper()}>
                <button
                  type="button"
                  onClick={() => void rollbackSelectedFromDrda()}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
                >
                  <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित को DRDA से वापस लाएं</span>
                </button>
              </Show>
              <button
                type="button"
                onClick={() => setSelectionIds("selectedSanctionIds", [])}
                class="cursor-pointer rounded-lg border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-200"
              >
                चयन हटाएं
              </button>
            </div>
            <span class="tabular-metrics font-extrabold text-purple-900">
              प्रपत्र हेतु चयनित:{" "}
              {drdaList().filter((r) => portalState.selectedSanctionIds.includes(r.id)).length}
            </span>
          </div>

          <Show
            when={drdaPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                अभी Sent to DRDA में कोई लाभुक नहीं है — सत्यापित सूची से योग्य लाभुकों को DRDA भेजें
              </div>
            }
          >
            <div class="space-y-3">
              <For each={drdaPage().items}>
                {(rec, idx) => (
                  <BeneficiaryCard
                    record={rec}
                    serialNo={drdaPage().start + idx() + 1}
                    isDrdaContext
                    pdfBusy={props.pdfBusy}
                    onPrintThreePageForm={props.onPrintThreePageForm}
                  />
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={drdaPage().page}
              totalItems={drdaList().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "drda", p)}
            />
          </div>
        </section>
      </Match>

      <Match when={portalState.activeTab === "sanctioned"}>
        <section class="space-y-4">
          <div class="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex min-w-0 items-center gap-2">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600" />
                <h2 class="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-950">
                  <Landmark size={15} class="shrink-0 text-emerald-800" aria-hidden="true" />
                  <span>जिला से स्वीकृत लाभुक सूची (District Sanctioned)</span>
                </h2>
                <span class="tabular-metrics rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-emerald-900 shadow-sm">
                  {sanctionedList().length}
                </span>
              </div>
              <PaginationBar
                currentPage={sanctionedPage().page}
                totalItems={sanctionedList().length}
                pageSize={PAGE_SIZE_CARDS}
                onPageChange={(p) => setPortalState("pages", "sanctioned", p)}
              />
            </div>
            <BeneficiarySearchBar />
          </div>

          <Show when={props.onPrintSanctionedRegForm}>
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-200 bg-white px-4 py-2.5 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center gap-1.5 font-extrabold text-purple-950">
                  <PenTool size={14} class="shrink-0 text-purple-700" aria-hidden="true" />
                  <span>3-पेज रजि. PDF डिजिटल Sign (Optional):</span>
                </span>
                <button
                  type="button"
                  aria-pressed={Boolean(props.regSahayakSigEnabled)}
                  onClick={() => props.onToggleRegSahayakSig?.()}
                  class={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-extrabold transition ${
                    props.regSahayakSigEnabled
                      ? "border-emerald-700 bg-emerald-700 text-white shadow-2xs"
                      : "border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    class={`h-1.5 w-1.5 rounded-full ${
                      props.regSahayakSigEnabled ? "bg-emerald-200" : "bg-stone-400"
                    }`}
                  />
                  <span>सहायक Sign: {props.regSahayakSigEnabled ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(props.regBdoSigEnabled)}
                  onClick={() => props.onToggleRegBdoSig?.()}
                  class={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-extrabold transition ${
                    props.regBdoSigEnabled
                      ? "border-indigo-700 bg-indigo-700 text-white shadow-2xs"
                      : "border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    class={`h-1.5 w-1.5 rounded-full ${
                      props.regBdoSigEnabled ? "bg-indigo-200" : "bg-stone-400"
                    }`}
                  />
                  <span>BDO Sign: {props.regBdoSigEnabled ? "ON" : "OFF"}</span>
                </button>
              </div>
              <span class="text-[11px] font-semibold text-stone-500">
                Sign OFF रहने पर सहायक का केवल नाम प्रिंट होगा — जब चाहें ON/OFF करें
              </span>
            </div>
          </Show>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-white px-4 py-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectionIds(
                    "selectedSanctionedIds",
                    sanctionedList().map((r) => r.id),
                  )
                }
                class="cursor-pointer rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                सभी स्वीकृत चुनें
              </button>
              <Show when={selectedSanctionedIdsInView().length > 0}>
                <button
                  type="button"
                  onClick={() => setSelectionIds("selectedSanctionedIds", [])}
                  class="cursor-pointer rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-[11px] font-extrabold text-stone-700 hover:bg-stone-100"
                >
                  चयन हटाएं
                </button>
              </Show>
              <Show when={props.onPrintBatchSanctionedRegForm}>
                <button
                  type="button"
                  disabled={Boolean(props.regPdfBusy) || selectedSanctionedIdsInView().length === 0}
                  onClick={() =>
                    props.onPrintBatchSanctionedRegForm?.(selectedSanctionedIdsInView())
                  }
                  class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-purple-800 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-purple-900 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
                >
                  <Show
                    when={props.regPdfBusy && props.regBatchProgress}
                    fallback={<FileDown size={13} class="shrink-0" aria-hidden="true" />}
                  >
                    <LoaderCircle size={13} class="animate-spin shrink-0" aria-hidden="true" />
                  </Show>
                  <span class="tabular-metrics">
                    {props.regPdfBusy && props.regBatchProgress
                      ? `PDF बन रहा (${props.regBatchProgress.current}/${props.regBatchProgress.total})...`
                      : `चयनित अलग-अलग PDF (${selectedSanctionedIdsInView().length})`}
                  </span>
                </button>
              </Show>
              <Show when={isMaster()}>
                <Show when={props.onTriggerSanctionListExcel}>
                  <button
                    type="button"
                    title="Excel शीट अपलोड कर मैच हुए लाभुकों को 'जिला से स्वीकृत' में अपडेट करें"
                    onClick={() => props.onTriggerSanctionListExcel?.()}
                    class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-700 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
                  >
                    <Upload size={12} class="shrink-0" aria-hidden="true" />
                    <span>हाउस स्वीकृति Excel अपलोड</span>
                  </button>
                </Show>
                <button
                  type="button"
                  onClick={() => {
                    const targetIds = selectedSanctionedIdsInView();
                    if (targetIds.length > 0) {
                      setDistrictSanctionFlag(targetIds, false);
                      setSelectionIds("selectedSanctionedIds", []);
                    }
                  }}
                  class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-950"
                >
                  <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                  <span>चयनित की स्वीकृति हटाएं</span>
                </button>
              </Show>
            </div>
            <span class="tabular-metrics font-extrabold text-emerald-900">
              चयनित: {selectedSanctionedIdsInView().length}
            </span>
          </div>

          <Show
            when={sanctionedPage().items.length > 0}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-xs font-bold text-stone-500">
                अभी कोई लाभुक जिला स्वीकृत नहीं है
              </div>
            }
          >
            <div class="space-y-3">
              <For each={sanctionedPage().items}>
                {(r, idx) => (
                  <article class="rounded-2xl border-2 border-emerald-400 border-l-[5px] border-l-emerald-600 bg-emerald-50/75 p-4 shadow-sm">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex min-w-0 flex-wrap items-center gap-2">
                        <input
                          type="checkbox"
                          checked={portalState.selectedSanctionedIds.includes(r.id)}
                          onChange={() => toggleSelectionId("selectedSanctionedIds", r.id)}
                          aria-label={`${r.name || r.regNo || r.id} चुनें`}
                          class="h-4 w-4 cursor-pointer accent-emerald-700"
                        />
                        <span class="tabular-metrics rounded-lg bg-stone-800 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          #{sanctionedPage().start + idx() + 1}
                        </span>
                        <Show when={String(r.priorityOrder || "").trim()}>
                          <span class="tabular-metrics rounded-lg border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                            Priority No.: {String(r.priorityOrder).trim()}
                          </span>
                        </Show>
                        <strong class="text-sm font-extrabold text-stone-900">
                          {r.name || "(बिना नाम)"}
                        </strong>
                        <span class="font-mono text-[11px] text-stone-500">{r.regNo || r.id}</span>
                        <span class="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                          <Landmark size={11} class="shrink-0" aria-hidden="true" />
                          <span>जिला स्वीकृत</span>
                        </span>
                        <Show when={!hasKhataKhesraValue(r.khataKhesra)}>
                          <span class="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-950">
                            <span>बिना खाता/खेसरा • स्टेज: जिला से स्वीकृत</span>
                          </span>
                        </Show>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <Show when={props.onPrintSanctionedRegForm}>
                          <button
                            type="button"
                            disabled={Boolean(props.regPdfBusy)}
                            onClick={() => props.onPrintSanctionedRegForm?.(r.id)}
                            class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-800 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-purple-900 disabled:cursor-wait disabled:opacity-65"
                          >
                            <Show
                              when={props.regPdfBusy}
                              fallback={<FileText size={13} class="shrink-0" aria-hidden="true" />}
                            >
                              <LoaderCircle
                                size={13}
                                class="shrink-0 animate-spin"
                                aria-hidden="true"
                              />
                            </Show>
                            <span>{props.regPdfBusy ? "PDF बन रहा..." : "3-पेज रजि. फॉर्म PDF"}</span>
                          </button>
                        </Show>
                        <Show when={isMaster()}>
                          <button
                            type="button"
                            onClick={() => setDistrictSanctionFlag([r.id], false)}
                            class="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800"
                          >
                            <CircleCheck size={13} class="shrink-0" aria-hidden="true" />
                            <span>स्वीकृत</span>
                            <span aria-hidden="true">•</span>
                            <Undo2 size={12} class="shrink-0" aria-hidden="true" />
                            <span>हटाएं</span>
                          </button>
                        </Show>
                      </div>
                    </div>
                    <div class="mt-1 text-xs text-stone-600">
                      पिता/पति: <strong>{r.father || "-"}</strong> • {r.panchayat} (
                      {r.village || "-"}) • कोटि: {r.category || "-"}
                      <Show when={r.mobile}>
                        {" • "}
                        <span class="inline-flex items-center gap-1 align-baseline">
                          <Phone size={11} class="shrink-0 text-stone-500" aria-hidden="true" />
                          <span>{r.mobile}</span>
                        </span>
                      </Show>
                    </div>
                    <Show
                      when={
                        r.aadhaarNo ||
                        hasKhataKhesraValue(r.khataKhesra) ||
                        hasActualJobCard(r.jobCard) ||
                        r.chauhaddiNorth ||
                        r.chauhaddiSouth ||
                        r.chauhaddiEast ||
                        r.chauhaddiWest
                      }
                    >
                      <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-stone-700">
                        <Show when={r.aadhaarNo}>
                          <span class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 font-mono text-emerald-900">
                            <CreditCard size={11} class="shrink-0" aria-hidden="true" />
                            <span>आधार: {r.aadhaarNo}</span>
                          </span>
                        </Show>
                        <Show when={hasKhataKhesraValue(r.khataKhesra)}>
                          <span class="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-0.5 text-sky-900">
                            <Wheat size={11} class="shrink-0" aria-hidden="true" />
                            <span>खाता/खेसरा: {r.khataKhesra}</span>
                          </span>
                        </Show>
                        <Show when={hasActualJobCard(r.jobCard)}>
                          <span class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-0.5 font-mono text-stone-800">
                            <span>जॉब कार्ड: {r.jobCard}</span>
                          </span>
                        </Show>
                        <Show
                          when={
                            r.chauhaddiNorth ||
                            r.chauhaddiSouth ||
                            r.chauhaddiEast ||
                            r.chauhaddiWest
                          }
                        >
                          <span class="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-950">
                            <Compass size={11} class="shrink-0" aria-hidden="true" />
                            <span>
                              चौहद्दी: उ-{r.chauhaddiNorth || "-"} / द-{r.chauhaddiSouth || "-"} / पू-
                              {r.chauhaddiEast || "-"} / प-{r.chauhaddiWest || "-"}
                            </span>
                          </span>
                        </Show>
                      </div>
                    </Show>
                    <ActivityHistoryBox record={r} />
                  </article>
                )}
              </For>
            </div>
          </Show>

          <div class="flex justify-center pt-2">
            <PaginationBar
              currentPage={sanctionedPage().page}
              totalItems={sanctionedList().length}
              pageSize={PAGE_SIZE_CARDS}
              onPageChange={(p) => setPortalState("pages", "sanctioned", p)}
            />
          </div>
        </section>
      </Match>
    </Switch>
  );
}

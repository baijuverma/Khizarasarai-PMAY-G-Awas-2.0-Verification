import { Show, createEffect, createSignal, createUniqueId, type JSX } from "solid-js";
import {
  Check,
  CircleCheck,
  ClipboardList,
  FileDown,
  FilePenLine,
  RefreshCw,
  Save,
  X,
} from "lucide-solid";
import { closeSanctionModal, portalState, saveSanctionModalDetails } from "@shared/db";
import {
  computeTruePanchayatCategoryPriority,
  getNextPriorityOrderForRecord,
  showToast,
  type BeneficiaryRecord,
} from "@shared/lib";

export interface SanctionDetailsModalProps {
  onPrintSingleSanction: (rec: BeneficiaryRecord) => void;
}

function formatAadhaar4x4(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, "$1-");
}

export function SanctionDetailsModal(props: SanctionDetailsModalProps): JSX.Element {
  const prioId = createUniqueId();
  const aadhaarId = createUniqueId();
  const mobId = createUniqueId();
  const khataId = createUniqueId();
  const northId = createUniqueId();
  const southId = createUniqueId();
  const eastId = createUniqueId();
  const westId = createUniqueId();
  const remId = createUniqueId();

  const [priority, setPriority] = createSignal("");
  const [aadhaar, setAadhaar] = createSignal("");
  const [mobile, setMobile] = createSignal("");
  const [khata, setKhata] = createSignal("");
  const [north, setNorth] = createSignal("");
  const [south, setSouth] = createSignal("");
  const [east, setEast] = createSignal("");
  const [west, setWest] = createSignal("");
  const [remarks, setRemarks] = createSignal("");

  const activeRecord = () =>
    portalState.records.find((r) => r.id === portalState.sanctionModal.recId);

  createEffect(() => {
    if (!portalState.sanctionModal.open) return;
    const rec = activeRecord();
    if (!rec) return;
    setPriority(
      getNextPriorityOrderForRecord(rec, portalState.records, portalState.masterPanchayats),
    );
    setAadhaar(formatAadhaar4x4(rec.aadhaarNo || ""));
    setMobile(
      String(rec.mobile || "")
        .replace(/\D/g, "")
        .slice(-10),
    );
    setKhata(rec.khataKhesra || "");
    setNorth(rec.chauhaddiNorth || "");
    setSouth(rec.chauhaddiSouth || "");
    setEast(rec.chauhaddiEast || "");
    setWest(rec.chauhaddiWest || "");
    setRemarks(
      portalState.sanctionModal.draftRemarks ||
        rec.remarks ||
        (portalState.sanctionModal.markEligible ? "योग्य" : ""),
    );
  });

  const handleCalcTruePriority = () => {
    const rec = activeRecord();
    if (!rec) return;
    const val = computeTruePanchayatCategoryPriority(
      rec,
      portalState.records,
      portalState.masterPanchayats,
    );
    if (val) {
      setPriority(val);
      showToast(`सूची क्रम: ${val}`, "info");
    }
  };

  const submitDetails = (andPrint = false, forceMarkEligible?: boolean) => {
    const modal = portalState.sanctionModal;
    const shouldMarkEligible = forceMarkEligible ?? modal.markEligible;
    const saved = saveSanctionModalDetails({
      recId: modal.recId,
      markEligible: shouldMarkEligible,
      priorityOrder: priority(),
      aadhaarNo: aadhaar(),
      mobile: mobile(),
      khataKhesra: khata(),
      chauhaddiNorth: north(),
      chauhaddiSouth: south(),
      chauhaddiEast: east(),
      chauhaddiWest: west(),
      remarks: remarks(),
    });
    if (!saved) return;
    closeSanctionModal();
    if (shouldMarkEligible) {
      showToast(`${saved.name || saved.regNo} — योग्य व स्वीकृति विवरण सेव हो गया!`);
    } else {
      showToast(`${saved.name || saved.regNo} — विवरण बिना स्टेटस बदले सेव हो गया!`);
    }
    if (andPrint) {
      props.onPrintSingleSanction(saved);
    }
  };

  return (
    <Show when={portalState.sanctionModal.open && activeRecord()}>
      {(rec) => (
        <div class="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/75 p-4 backdrop-blur-sm">
          <div class="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
            <div class="flex items-center justify-between border-b border-stone-200 bg-emerald-900 px-6 py-4 text-white">
              <div>
                <h3 class="flex items-center gap-1.5 text-base font-extrabold">
                  <Show
                    when={portalState.sanctionModal.markEligible}
                    fallback={
                      <Show
                        when={rec().status === "pending"}
                        fallback={<ClipboardList size={16} class="shrink-0" aria-hidden="true" />}
                      >
                        <FilePenLine size={16} class="shrink-0" aria-hidden="true" />
                      </Show>
                    }
                  >
                    <CircleCheck size={16} class="shrink-0" aria-hidden="true" />
                  </Show>
                  <span>
                    {portalState.sanctionModal.markEligible
                      ? "योग्य सत्यापन एवं स्वीकृति प्रपत्र विवरण (Optional)"
                      : rec().status === "pending"
                        ? "लंबित लाभुक विवरण भरें (बिना मार्क किए सेव)"
                        : "लाभुक आधार / खाता-खेसरा / चौहद्दी विवरण"}
                  </span>
                </h3>
                <p class="text-xs text-emerald-100">
                  {portalState.sanctionModal.markEligible
                    ? 'Priority No. ऑटो-फ़ेच रहेगा — आधार, मोबाइल, खाता-खेसरा व चौहद्दी वैकल्पिक हैं, बिना भरे भी "योग्य" सेव कर सकते हैं'
                    : "आधार, मोबाइल, चौहद्दी, खाता-खेसरा या टिप्पणी में से कोई भी फ़ील्ड अपनी सुविधा अनुसार खाली छोड़कर भी सेव कर सकते हैं — स्टेटस नहीं बदलेगा"}
                </p>
              </div>
              <button
                type="button"
                aria-label="मॉडल बंद करें"
                onClick={closeSanctionModal}
                class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white hover:bg-white/25"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitDetails(false);
              }}
              class="flex-1 space-y-4 overflow-y-auto p-6"
            >
              <div class="grid grid-cols-1 gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 sm:grid-cols-2">
                <div>
                  <div class="text-[10px] font-bold text-stone-500">लाभुक का नाम (Auto-Fetch)</div>
                  <div class="text-xs font-extrabold text-stone-900">{rec().name || "-"}</div>
                </div>
                <div>
                  <div class="text-[10px] font-bold text-stone-500">निबंधन संख्या / पंचायत / कोटि</div>
                  <div class="font-mono text-xs font-bold text-emerald-900">
                    {rec().regNo || rec().id} • {rec().panchayat || "-"} • कोटि:{" "}
                    {rec().category || "GEN"}
                  </div>
                </div>
                <div>
                  <div class="text-[10px] font-bold text-stone-500">पिता/पति का नाम</div>
                  <div class="text-xs font-bold text-stone-800">{rec().father || "-"}</div>
                </div>
                <div>
                  <div class="text-[10px] font-bold text-stone-500">जॉब कार्ड संख्या</div>
                  <div class="font-mono text-xs font-bold text-stone-800">
                    {rec().jobCard || "दर्ज नहीं"}
                  </div>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <div class="mb-1 flex items-center justify-between gap-1">
                    <label for={prioId} class="block text-xs font-extrabold text-stone-700">
                      Priority No.
                    </label>
                    <button
                      type="button"
                      onClick={handleCalcTruePriority}
                      title="पंचायत एवं कोटि की सूची से वास्तविक क्रम निकालें"
                      class="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950 hover:bg-amber-200"
                    >
                      <RefreshCw size={10} class="shrink-0" aria-hidden="true" />
                      <span>क्रम</span>
                    </button>
                  </div>
                  <input
                    id={prioId}
                    type="number"
                    min="1"
                    value={priority()}
                    onInput={(e) => setPriority(e.currentTarget.value)}
                    placeholder="Priority No..."
                    class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label for={aadhaarId} class="mb-1 block text-xs font-extrabold text-emerald-900">
                    आधार (12 अंक - Opt.)
                  </label>
                  <input
                    id={aadhaarId}
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={aadhaar()}
                    onInput={(e) => setAadhaar(formatAadhaar4x4(e.currentTarget.value))}
                    placeholder="XXXX-XXXX-XXXX"
                    class="min-h-10 w-full rounded-xl border-2 border-emerald-400 bg-white px-3 font-mono text-xs font-extrabold tracking-wider text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label for={mobId} class="mb-1 block text-xs font-extrabold text-stone-700">
                    मोबाइल नं. (Opt.)
                  </label>
                  <input
                    id={mobId}
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobile()}
                    onInput={(e) =>
                      setMobile(e.currentTarget.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="10 अंकों का नं..."
                    class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 font-mono text-xs font-bold text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label for={khataId} class="mb-1 block text-xs font-extrabold text-stone-700">
                    खाता / खेसरा (Opt.)
                  </label>
                  <input
                    id={khataId}
                    type="text"
                    value={khata()}
                    onInput={(e) => setKhata(e.currentTarget.value)}
                    placeholder="खाता- 12, खेसरा- 456"
                    class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div class="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                <div class="text-xs font-extrabold text-stone-900">
                  Proposed Site की चौहद्दी (Optional)
                </div>
                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label for={northId} class="mb-1 block text-[11px] font-bold text-stone-700">
                      उ० (उत्तर / North)
                    </label>
                    <input
                      id={northId}
                      type="text"
                      value={north()}
                      onInput={(e) => setNorth(e.currentTarget.value)}
                      placeholder="उत्तर दिशा..."
                      class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                    />
                  </div>
                  <div>
                    <label for={southId} class="mb-1 block text-[11px] font-bold text-stone-700">
                      द० (दक्षिण / South)
                    </label>
                    <input
                      id={southId}
                      type="text"
                      value={south()}
                      onInput={(e) => setSouth(e.currentTarget.value)}
                      placeholder="दक्षिण दिशा..."
                      class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                    />
                  </div>
                  <div>
                    <label for={eastId} class="mb-1 block text-[11px] font-bold text-stone-700">
                      पू० (पूर्व / East)
                    </label>
                    <input
                      id={eastId}
                      type="text"
                      value={east()}
                      onInput={(e) => setEast(e.currentTarget.value)}
                      placeholder="पूर्व दिशा..."
                      class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                    />
                  </div>
                  <div>
                    <label for={westId} class="mb-1 block text-[11px] font-bold text-stone-700">
                      प० (पश्चिम / West)
                    </label>
                    <input
                      id={westId}
                      type="text"
                      value={west()}
                      onInput={(e) => setWest(e.currentTarget.value)}
                      placeholder="पश्चिम दिशा..."
                      class="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label for={remId} class="mb-1 block text-xs font-extrabold text-stone-700">
                  अभ्युक्ति (Remarks)
                </label>
                <input
                  id={remId}
                  type="text"
                  value={remarks()}
                  onInput={(e) => setRemarks(e.currentTarget.value)}
                  placeholder={
                    portalState.sanctionModal.markEligible
                      ? "योग्य / सत्यापित"
                      : "टिप्पणी दर्ज करें (वैकल्पिक)"
                  }
                  class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                />
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                <Show
                  when={portalState.sanctionModal.markEligible || rec().status === "eligible"}
                  fallback={
                    <button
                      type="button"
                      onClick={() => submitDetails(false, true)}
                      class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-700 hover:text-white"
                    >
                      <Check size={14} strokeWidth={2.5} class="shrink-0" aria-hidden="true" />
                      <span>सेव + योग्य मार्क करें</span>
                    </button>
                  }
                >
                  <button
                    type="button"
                    onClick={() => submitDetails(true)}
                    class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-stone-950 shadow-sm hover:bg-amber-400"
                  >
                    <FileDown size={14} class="shrink-0" aria-hidden="true" />
                    <span>योग्य सेव करें और PDF डाउनलोड करें</span>
                  </button>
                </Show>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeSanctionModal}
                    class="min-h-10 cursor-pointer rounded-xl border border-stone-300 px-4 text-xs font-bold text-stone-700 hover:bg-stone-100"
                  >
                    रद्द करें
                  </button>
                  <button
                    type="submit"
                    class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-5 text-xs font-extrabold text-white hover:bg-emerald-900"
                  >
                    <Show
                      when={portalState.sanctionModal.markEligible}
                      fallback={<Save size={14} class="shrink-0" aria-hidden="true" />}
                    >
                      <Check size={14} strokeWidth={2.5} class="shrink-0" aria-hidden="true" />
                    </Show>
                    <span>
                      {portalState.sanctionModal.markEligible
                        ? "योग्य सेव करें"
                        : rec().status === "pending"
                          ? "विवरण सेव करें (लंबित ही रखें)"
                          : "विवरण अपडेट करें"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </Show>
  );
}

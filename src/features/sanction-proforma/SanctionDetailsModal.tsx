import { Show, createEffect, createSignal, createUniqueId, type JSX } from "solid-js";
import {
  closeSanctionModal,
  portalState,
  saveSanctionModalDetails,
} from "@shared/db";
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
  const khataId = createUniqueId();
  const northId = createUniqueId();
  const southId = createUniqueId();
  const eastId = createUniqueId();
  const westId = createUniqueId();
  const remId = createUniqueId();

  const [priority, setPriority] = createSignal("");
  const [aadhaar, setAadhaar] = createSignal("");
  const [khata, setKhata] = createSignal("");
  const [north, setNorth] = createSignal("");
  const [south, setSouth] = createSignal("");
  const [east, setEast] = createSignal("");
  const [west, setWest] = createSignal("");
  const [remarks, setRemarks] = createSignal("योग्य");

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
    setKhata(rec.khataKhesra || "");
    setNorth(rec.chauhaddiNorth || "");
    setSouth(rec.chauhaddiSouth || "");
    setEast(rec.chauhaddiEast || "");
    setWest(rec.chauhaddiWest || "");
    setRemarks(portalState.sanctionModal.draftRemarks || rec.remarks || "योग्य");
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

  const submitDetails = (andPrint = false) => {
    const modal = portalState.sanctionModal;
    const saved = saveSanctionModalDetails({
      recId: modal.recId,
      markEligible: modal.markEligible,
      priorityOrder: priority(),
      aadhaarNo: aadhaar(),
      khataKhesra: khata(),
      chauhaddiNorth: north(),
      chauhaddiSouth: south(),
      chauhaddiEast: east(),
      chauhaddiWest: west(),
      remarks: remarks(),
    });
    if (!saved) return;
    closeSanctionModal();
    showToast(`✅ ${saved.name || saved.regNo} — योग्य व स्वीकृति विवरण सेव हो गया!`);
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
                <h3 class="text-base font-extrabold">
                  {portalState.sanctionModal.markEligible
                    ? "✓ योग्य सत्यापन एवं स्वीकृति प्रपत्र विवरण (Optional)"
                    : "📋 योग्य लाभुक विवरण एवं स्वीकृति प्रपत्र (Optional)"}
                </h3>
                <p class="text-xs text-emerald-100">
                  Priority No. ऑटो-फ़ेच रहेगा — आधार, खाता-खेसरा व चौहद्दी वैकल्पिक (Optional) हैं,
                  बिना भरे भी "योग्य" सेव कर सकते हैं
                </p>
              </div>
              <button
                type="button"
                aria-label="मॉडल बंद करें"
                onClick={closeSanctionModal}
                class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white hover:bg-white/25"
              >
                ✕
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
                  <div class="text-[10px] font-bold text-stone-500">
                    निबंधन संख्या / पंचायत / कोटि
                  </div>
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

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <div class="mb-1 flex items-center justify-between gap-1">
                    <label for={prioId} class="block text-xs font-extrabold text-stone-700">
                      Priority No.
                    </label>
                    <button
                      type="button"
                      onClick={handleCalcTruePriority}
                      title="पंचायत एवं कोटि की सूची से वास्तविक क्रम निकालें"
                      class="cursor-pointer rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950 hover:bg-amber-200"
                    >
                      🔄 सूची क्रम निकालें
                    </button>
                  </div>
                  <input
                    id={prioId}
                    type="number"
                    min="1"
                    value={priority()}
                    onInput={(e) => setPriority(e.currentTarget.value)}
                    placeholder="Priority No. दर्ज करें..."
                    class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label for={aadhaarId} class="mb-1 block text-xs font-extrabold text-emerald-900">
                    आधार संख्या (12 अंक - Optional)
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
                  <label for={khataId} class="mb-1 block text-xs font-extrabold text-stone-700">
                    खाता / खेसरा (Optional)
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
                  placeholder="योग्य / सत्यापित"
                  class="min-h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-900"
                />
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                <button
                  type="button"
                  onClick={() => submitDetails(true)}
                  class="min-h-10 cursor-pointer rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-stone-950 shadow-sm hover:bg-amber-400"
                >
                  💾 योग्य सेव करें और PDF डाउनलोड करें
                </button>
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
                    class="min-h-10 cursor-pointer rounded-xl bg-emerald-800 px-5 text-xs font-extrabold text-white hover:bg-emerald-900"
                  >
                    ✓ योग्य सेव करें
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

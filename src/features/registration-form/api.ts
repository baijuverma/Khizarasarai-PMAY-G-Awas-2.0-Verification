import { portalState } from "@shared/db";
import { getSahayakForPanchayat, showToast, type BeneficiaryRecord } from "@shared/lib";
import { compileTypstPdf, downloadPdfBytes, yieldToUi } from "@shared/pdf";
import { REGISTRATION_SVG_ASSETS } from "./assets";
import { buildRegistrationFormData, buildRegistrationPdfFilename } from "./logic";
import {
  includeBdoSig,
  includeSahayakSig,
  regBatchProgress,
  regPdfGenerating,
  setRegBatchProgress,
  setRegPdfGenerating,
} from "./pdf-state";
import { REGISTRATION_FORM_TYPST } from "./typst-template";

export { includeBdoSig, includeSahayakSig, regBatchProgress, regPdfGenerating };

const MULTI_DOWNLOAD_GAP_MS = 260;

function decodeDataImageBytes(dataUrl: string | undefined): Uint8Array | null {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const base64 = dataUrl.split(",")[1];
    if (!base64) return null;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** Finds a beneficiary record in portalState by internal ID or registration number. */
export function findBeneficiaryById(recId: string): BeneficiaryRecord | undefined {
  return portalState.records.find((r) => r.id === recId || r.regNo === recId);
}

export interface GenerateRegistrationPdfOptions {
  includeSahayakSig?: boolean;
  includeBdoSig?: boolean;
}

function buildRecordPdfAssets(
  rec: BeneficiaryRecord,
  wantSahayak: boolean,
  bdoBytes: Uint8Array | null,
): {
  shadowFiles: Record<string, Uint8Array | string>;
  hasSahayakSig: boolean;
  hasBdoSig: boolean;
} {
  const shadowFiles: Record<string, Uint8Array | string> = {
    ...REGISTRATION_SVG_ASSETS,
  };
  const assignedSahayak = getSahayakForPanchayat(
    rec.panchayat,
    portalState.sahayaks,
    portalState.masterPanchayats,
  );
  const sahBytes = wantSahayak ? decodeDataImageBytes(assignedSahayak?.signature) : null;
  if (sahBytes) shadowFiles["/sig_sah.png"] = sahBytes;
  if (bdoBytes) shadowFiles["/sig_bdo.png"] = bdoBytes;

  return {
    shadowFiles,
    hasSahayakSig: Boolean(sahBytes),
    hasBdoSig: Boolean(bdoBytes),
  };
}

async function compileOneRecordPdf(
  rec: BeneficiaryRecord,
  wantSahayak: boolean,
  bdoBytes: Uint8Array | null,
): Promise<Uint8Array> {
  const { shadowFiles, hasSahayakSig, hasBdoSig } = buildRecordPdfAssets(
    rec,
    wantSahayak,
    bdoBytes,
  );
  const dataJson = buildRegistrationFormData(rec, {
    masterPanchayats: portalState.masterPanchayats,
    sahayaks: portalState.sahayaks,
    hasSahayakSig,
    hasBdoSig,
  });
  return compileTypstPdf(REGISTRATION_FORM_TYPST, {
    dataJson,
    shadowFiles,
  });
}

function makeUniqueFilename(baseName: string, usedNames: Set<string>): string {
  if (!usedNames.has(baseName)) {
    usedNames.add(baseName);
    return baseName;
  }
  const stem = baseName.replace(/\.pdf$/i, "");
  let n = 2;
  while (usedNames.has(`${stem}_${n}.pdf`)) n++;
  const unique = `${stem}_${n}.pdf`;
  usedNames.add(unique);
  return unique;
}

/** Generates and downloads the 3-page A4 Vector Registration Form PDF for one beneficiary. */
export async function generateThreePageRegistrationPdf(
  recId: string,
  opts?: GenerateRegistrationPdfOptions,
): Promise<void> {
  const rec = findBeneficiaryById(recId);
  if (!rec) {
    showToast("लाभुक का विवरण नहीं मिला", "warn");
    return;
  }
  if (regPdfGenerating()) {
    showToast("⏳ पहले से एक 3-पेज रजिस्ट्रेशन PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setRegPdfGenerating(true);
    setRegBatchProgress(null);
    showToast(`📄 ${rec.name || rec.regNo} का 3-पेज रजिस्ट्रेशन फॉर्म PDF तैयार हो रहा है...`, "info");
    await yieldToUi();

    const wantSahayak = opts?.includeSahayakSig ?? includeSahayakSig();
    const wantBdo = opts?.includeBdoSig ?? includeBdoSig();
    const bdoBytes = wantBdo ? decodeDataImageBytes(portalState.bdoSignature) : null;

    if (wantSahayak) {
      const assignedSahayak = getSahayakForPanchayat(
        rec.panchayat,
        portalState.sahayaks,
        portalState.masterPanchayats,
      );
      if (!decodeDataImageBytes(assignedSahayak?.signature)) {
        showToast(
          "ℹ️ इस पंचायत के सहायक का डिजिटल Sign अपलोड नहीं है — बिना सहायक Sign के PDF बन रहा है",
          "info",
        );
      }
    }
    if (wantBdo && !bdoBytes) {
      showToast("ℹ️ BDO का डिजिटल Sign अपलोड नहीं है — बिना BDO Sign के PDF बन रहा है", "info");
    }

    const pdfBytes = await compileOneRecordPdf(rec, wantSahayak, bdoBytes);
    const fileName = buildRegistrationPdfFilename(rec);
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("3-Page Registration Form PDF generation failed:", err);
    showToast("3-पेज रजिस्ट्रेशन फॉर्म PDF बनाने में त्रुटि आई", "error");
  } finally {
    setRegPdfGenerating(false);
    setRegBatchProgress(null);
  }
}

/** Generates and downloads a separate named 3-page A4 Vector PDF for each selected beneficiary. */
export async function generateSeparateRegistrationPdfs(
  recIds: string[],
  opts?: GenerateRegistrationPdfOptions,
): Promise<void> {
  const uniqueIds = Array.from(new Set(recIds));
  const targets = uniqueIds
    .map((id) => findBeneficiaryById(id))
    .filter((r): r is BeneficiaryRecord => Boolean(r));

  if (targets.length === 0) {
    showToast("कृपया पहले कम से कम एक लाभुक के चेकबॉक्स (☑) पर टिक करें", "warn");
    return;
  }

  if (targets.length === 1) {
    await generateThreePageRegistrationPdf(targets[0].id, opts);
    return;
  }

  if (regPdfGenerating()) {
    showToast("⏳ पहले से एक 3-पेज रजिस्ट्रेशन PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setRegPdfGenerating(true);
    setRegBatchProgress({ current: 0, total: targets.length });
    showToast(
      `📄 ${targets.length} लाभुकों के अलग-अलग 3-पेज PDF तैयार हो रहे हैं... कृपया प्रतीक्षा करें`,
      "info",
    );
    await yieldToUi();

    const wantSahayak = opts?.includeSahayakSig ?? includeSahayakSig();
    const wantBdo = opts?.includeBdoSig ?? includeBdoSig();
    const bdoBytes = wantBdo ? decodeDataImageBytes(portalState.bdoSignature) : null;

    if (wantBdo && !bdoBytes) {
      showToast("ℹ️ BDO का डिजिटल Sign अपलोड नहीं है — बिना BDO Sign के PDF बन रहे हैं", "info");
    }

    const usedNames = new Set<string>();
    let successCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const rec = targets[i];
      setRegBatchProgress({ current: i + 1, total: targets.length });
      await yieldToUi();

      try {
        const pdfBytes = await compileOneRecordPdf(rec, wantSahayak, bdoBytes);
        const fileName = makeUniqueFilename(buildRegistrationPdfFilename(rec), usedNames);
        downloadPdfBytes(pdfBytes, fileName);
        successCount++;
      } catch (itemErr) {
        console.error(`Failed PDF for ${rec.regNo || rec.id}:`, itemErr);
      }

      if (i < targets.length - 1) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, MULTI_DOWNLOAD_GAP_MS));
      }
    }

    if (successCount === targets.length) {
      showToast(`✅ सभी ${successCount} लाभुकों के अलग-अलग 3-पेज PDF डाउनलोड हो गए!`);
    } else if (successCount > 0) {
      showToast(`⚠️ ${targets.length} में से ${successCount} लाभुकों के PDF डाउनलोड हुए`, "warn");
    } else {
      showToast("चयनित लाभुकों के PDF बनाने में त्रुटि आई", "error");
    }
  } catch (err) {
    console.error("Batch 3-Page Registration Form PDF generation failed:", err);
    showToast("बल्क 3-पेज PDF बनाने में त्रुटि आई", "error");
  } finally {
    setRegPdfGenerating(false);
    setRegBatchProgress(null);
  }
}

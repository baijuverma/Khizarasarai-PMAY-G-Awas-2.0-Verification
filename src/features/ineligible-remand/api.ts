import { portalState } from "@shared/db";
import { getSahayakForPanchayat, showToast, type BeneficiaryRecord } from "@shared/lib";
import { compileTypstPdf, downloadPdfBytes, yieldToUi } from "@shared/pdf";
import { buildIneligibleRemandData, buildRemandPdfFilename } from "./logic";
import {
  remandBatchProgress,
  remandPdfGenerating,
  setRemandBatchProgress,
  setRemandPdfGenerating,
} from "./pdf-state";
import { INELIGIBLE_REMAND_TYPST } from "./typst-template";

export { remandBatchProgress, remandPdfGenerating };

const MULTI_DOWNLOAD_GAP_MS = 260;

function decodeDataImage(
  dataUrl: string | undefined,
): { ext: "png" | "jpg"; bytes: Uint8Array } | null {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const base64 = dataUrl.split(",")[1];
    if (!base64) return null;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    const ext = dataUrl.includes("image/png") ? "png" : "jpg";
    return { ext, bytes };
  } catch {
    return null;
  }
}

export function findRemandBeneficiaryById(recId: string): BeneficiaryRecord | undefined {
  return portalState.records.find((r) => r.id === recId || r.regNo === recId);
}

export interface GenerateIneligibleRemandOptions {
  abhilekhNo?: string;
  actionDate?: string;
  gramSabhaDate?: string;
  forwardDate?: string;
  ddcDate?: string;
  tola?: string;
  showReason?: boolean;
  reasonOverride?: string;
}

function resolveMasterSignatures(rec: BeneficiaryRecord): {
  shadowFiles: Record<string, Uint8Array>;
  sahSigPath: string;
  supSigPath: string;
  bdoSigPath: string;
  ddcSigPath: string;
} {
  const shadowFiles: Record<string, Uint8Array> = {};
  if (!portalState.enableDigitalSignatures) {
    return { shadowFiles, sahSigPath: "", supSigPath: "", bdoSigPath: "", ddcSigPath: "" };
  }

  const assignedSahayak = getSahayakForPanchayat(
    rec.panchayat,
    portalState.sahayaks,
    portalState.masterPanchayats,
  );

  let sahSigPath = "";
  if (
    portalState.enableSahayakSignature !== false &&
    assignedSahayak?.enableSignature !== false
  ) {
    const decoded = decodeDataImage(assignedSahayak?.signature);
    if (decoded) {
      sahSigPath = `/sig_sah.${decoded.ext}`;
      shadowFiles[sahSigPath] = decoded.bytes;
    }
  }

  let supSigPath = "";
  if (portalState.enableSupervisorSignature !== false) {
    const decoded = decodeDataImage(portalState.supervisorSignature);
    if (decoded) {
      supSigPath = `/sig_sup.${decoded.ext}`;
      shadowFiles[supSigPath] = decoded.bytes;
    }
  }

  let bdoSigPath = "";
  if (portalState.enableBdoSignature !== false) {
    const decoded = decodeDataImage(portalState.bdoSignature);
    if (decoded) {
      bdoSigPath = `/sig_bdo.${decoded.ext}`;
      shadowFiles[bdoSigPath] = decoded.bytes;
    }
  }

  let ddcSigPath = "";
  if (portalState.enableDdcSignature !== false) {
    const decoded = decodeDataImage(portalState.ddcSignature);
    if (decoded) {
      ddcSigPath = `/sig_ddc.${decoded.ext}`;
      shadowFiles[ddcSigPath] = decoded.bytes;
    }
  }

  return { shadowFiles, sahSigPath, supSigPath, bdoSigPath, ddcSigPath };
}

async function compileOneRemandPdf(
  rec: BeneficiaryRecord,
  opts?: GenerateIneligibleRemandOptions,
): Promise<Uint8Array> {
  const sigs = resolveMasterSignatures(rec);
  const dataJson = buildIneligibleRemandData(rec, {
    masterPanchayats: portalState.masterPanchayats,
    sahayaks: portalState.sahayaks,
    supervisorName: portalState.supervisorName || "पंकज कुमार",
    abhilekhNo: opts?.abhilekhNo,
    actionDate: opts?.actionDate,
    gramSabhaDate: opts?.gramSabhaDate,
    forwardDate: opts?.forwardDate,
    ddcDate: opts?.ddcDate,
    tola: opts?.tola,
    showReason: opts?.showReason ?? portalState.enableRemandReason !== false,
    reasonOverride: opts?.reasonOverride,
    sahSigPath: sigs.sahSigPath,
    supSigPath: sigs.supSigPath,
    bdoSigPath: sigs.bdoSigPath,
    ddcSigPath: sigs.ddcSigPath,
  });

  return compileTypstPdf(INELIGIBLE_REMAND_TYPST, {
    dataJson,
    shadowFiles: sigs.shadowFiles,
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

/** Generates and downloads the A4 Vector Ineligible Remand Record PDF for one beneficiary. */
export async function generateIneligibleRemandPdf(
  recId: string,
  opts?: GenerateIneligibleRemandOptions,
): Promise<void> {
  const rec = findRemandBeneficiaryById(recId);
  if (!rec) {
    showToast("लाभुक का विवरण नहीं मिला", "warn");
    return;
  }
  if (remandPdfGenerating()) {
    showToast("⏳ पहले से एक अयोग्य Remand PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setRemandPdfGenerating(true);
    setRemandBatchProgress(null);
    showToast(`📄 ${rec.name || rec.regNo} का अयोग्य Remand PDF तैयार हो रहा है...`, "info");
    await yieldToUi();

    const pdfBytes = await compileOneRemandPdf(rec, opts);
    const fileName = buildRemandPdfFilename(rec);
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("Ineligible Remand PDF generation failed:", err);
    showToast("अयोग्य Remand PDF बनाने में त्रुटि आई", "error");
  } finally {
    setRemandPdfGenerating(false);
    setRemandBatchProgress(null);
  }
}

/** Generates and downloads separate named A4 Vector Remand PDFs for each selected beneficiary. */
export async function generateBatchIneligibleRemandPdfs(
  recIds: string[],
  opts?: GenerateIneligibleRemandOptions,
): Promise<void> {
  const uniqueIds = Array.from(new Set(recIds));
  const targets = uniqueIds
    .map((id) => findRemandBeneficiaryById(id))
    .filter((r): r is BeneficiaryRecord => Boolean(r));

  if (targets.length === 0) {
    showToast("कृपया पहले कम से कम एक अयोग्य लाभुक के चेकबॉक्स (☑) पर टिक करें", "warn");
    return;
  }

  if (targets.length === 1) {
    await generateIneligibleRemandPdf(targets[0].id, opts);
    return;
  }

  if (remandPdfGenerating()) {
    showToast("⏳ पहले से एक अयोग्य Remand PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setRemandPdfGenerating(true);
    setRemandBatchProgress({ current: 0, total: targets.length });
    showToast(
      `📄 ${targets.length} अयोग्य लाभुकों के अलग-अलग Remand PDF तैयार हो रहे हैं... कृपया प्रतीक्षा करें`,
      "info",
    );
    await yieldToUi();

    const usedNames = new Set<string>();
    let successCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const rec = targets[i];
      setRemandBatchProgress({ current: i + 1, total: targets.length });
      await yieldToUi();

      try {
        const pdfBytes = await compileOneRemandPdf(rec, opts);
        const fileName = makeUniqueFilename(buildRemandPdfFilename(rec), usedNames);
        downloadPdfBytes(pdfBytes, fileName);
        successCount++;
      } catch (itemErr) {
        console.error(`Failed Remand PDF for ${rec.regNo || rec.id}:`, itemErr);
      }

      if (i < targets.length - 1) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, MULTI_DOWNLOAD_GAP_MS));
      }
    }

    if (successCount === targets.length) {
      showToast(`✅ सभी ${successCount} लाभुकों के अलग-अलग Remand PDF डाउनलोड हो गए!`);
    } else if (successCount > 0) {
      showToast(
        `⚠️ ${targets.length} में से ${successCount} लाभुकों के Remand PDF डाउनलोड हुए`,
        "warn",
      );
    } else {
      showToast("चयनित लाभुकों के Remand PDF बनाने में त्रुटि आई", "error");
    }
  } catch (err) {
    console.error("Batch Ineligible Remand PDF generation failed:", err);
    showToast("बल्क अयोग्य Remand PDF बनाने में त्रुटि आई", "error");
  } finally {
    setRemandPdfGenerating(false);
    setRemandBatchProgress(null);
  }
}

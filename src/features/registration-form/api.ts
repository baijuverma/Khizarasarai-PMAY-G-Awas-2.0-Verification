import { portalState } from "@shared/db";
import { getSahayakForPanchayat, showToast, type BeneficiaryRecord } from "@shared/lib";
import { compileTypstPdf, downloadPdfBytes, yieldToUi } from "@shared/pdf";
import { REGISTRATION_SVG_ASSETS } from "./assets";
import { buildRegistrationFormData, buildRegistrationPdfFilename } from "./logic";
import { regPdfGenerating, setRegPdfGenerating } from "./pdf-state";
import { REGISTRATION_FORM_TYPST } from "./typst-template";

export { regPdfGenerating };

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

/** Generates and downloads the 3-page A4 Vector Registration Form PDF for one beneficiary. */
export async function generateThreePageRegistrationPdf(recId: string): Promise<void> {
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
    showToast(`📄 ${rec.name || rec.regNo} का 3-पेज रजिस्ट्रेशन फॉर्म PDF तैयार हो रहा है...`, "info");
    await yieldToUi();

    const shadowFiles: Record<string, Uint8Array | string> = {
      ...REGISTRATION_SVG_ASSETS,
    };

    const showSigs = Boolean(portalState.enableDigitalSignatures);
    const assignedSahayak = getSahayakForPanchayat(
      rec.panchayat,
      portalState.sahayaks,
      portalState.masterPanchayats,
    );
    const sahBytes =
      showSigs && assignedSahayak?.enableSignature !== false
        ? decodeDataImageBytes(assignedSahayak?.signature)
        : null;
    const bdoBytes =
      showSigs && portalState.enableBdoSignature !== false
        ? decodeDataImageBytes(portalState.bdoSignature)
        : null;

    if (sahBytes) shadowFiles["/sig_sah.png"] = sahBytes;
    if (bdoBytes) shadowFiles["/sig_bdo.png"] = bdoBytes;

    const dataJson = buildRegistrationFormData(rec, {
      masterPanchayats: portalState.masterPanchayats,
      sahayaks: portalState.sahayaks,
      hasSahayakSig: Boolean(sahBytes),
      hasBdoSig: Boolean(bdoBytes),
    });

    const pdfBytes = await compileTypstPdf(REGISTRATION_FORM_TYPST, {
      dataJson,
      shadowFiles,
    });
    const fileName = buildRegistrationPdfFilename(rec);
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("3-Page Registration Form PDF generation failed:", err);
    showToast("3-पेज रजिस्ट्रेशन फॉर्म PDF बनाने में त्रुटि आई", "error");
  } finally {
    setRegPdfGenerating(false);
  }
}

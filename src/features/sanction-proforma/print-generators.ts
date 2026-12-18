import {
  filteredRecords,
  markRejectionExported,
  markSanctionExported,
  portalState,
  setPrintHtml,
} from "@shared/db";
import {
  esc,
  formatPanchayatDisplay,
  getSahayakForPanchayat,
  getStatusHindi,
  normKey,
  showToast,
  todayFormatted,
  type BeneficiaryRecord,
} from "@shared/lib";

async function exportHtmlToPdfOrPrint(
  htmlContent: string,
  fileName: string,
  orientation: "landscape" | "portrait",
  wrapperWidthPx: number,
  toastMsg: string,
): Promise<void> {
  setPrintHtml(htmlContent);

  try {
    showToast(toastMsg, "info");
    const { default: html2pdf } = await import("html2pdf.js");
    const tempWrapper = document.createElement("div");
    tempWrapper.style.width = `${wrapperWidthPx}px`;
    tempWrapper.style.background = "#ffffff";
    tempWrapper.style.margin = "0";
    tempWrapper.style.padding = "0";
    tempWrapper.innerHTML = htmlContent;
    document.body.appendChild(tempWrapper);

    await html2pdf()
      .set({
        margin: [4, 4, 4, 4],
        filename: fileName,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false, scrollY: 0, scrollX: 0 },
        pagebreak: { mode: ["css", "legacy"], after: ".pdf-page-break", avoid: ["tr", ".sanction-footer"] },
        jsPDF: { unit: "mm", format: "a4", orientation },
      })
      .from(tempWrapper)
      .save()
      .then(() => {
        tempWrapper.remove();
        showToast(`✅ ${fileName} ऑटो-डाउनलोड हो गया!`);
      })
      .catch(() => {
        tempWrapper.remove();
        window.print();
      });
  } catch {
    setTimeout(() => window.print(), 150);
  }
}

export function printAwasSanctionProforma(
  singleRecord: BeneficiaryRecord | null = null,
  onlyNew = false,
  selectedOnly = false,
): void {
  const selSet = new Set(portalState.selectedSanctionIds);
  let list = singleRecord
    ? [singleRecord]
    : filteredRecords().filter((r) => {
        if (r.status !== "eligible") return false;
        if (selectedOnly) return selSet.has(r.id);
        if (onlyNew) return !r.sanctionExported;
        return true;
      });

  if (list.length === 0) {
    showToast(
      selectedOnly
        ? "कृपया पहले सत्यापित सूची में योग्य लाभुकों के चेकबॉक्स (☑ प्रपत्र / DRDA हेतु चुनें) पर टिक करें"
        : onlyNew
          ? "कोई नया योग्य लाभुक बाकी नहीं है — सभी का प्रपत्र पहले डाउनलोड हो चुका है"
          : 'इस फ़िल्टर में कोई योग्य (Eligible) लाभुक नहीं मिला — कृपया पहले लाभुक को "योग्य" सत्यापित करें',
      "warn",
    );
    return;
  }

  list = [...list].sort((a, b) => {
    const catRank = (r: BeneficiaryRecord) => {
      const c = normKey(r.category || "");
      return c === "SC" || c === "ST" ? 0 : 1;
    };
    const ra = catRank(a);
    const rb = catRank(b);
    if (ra !== rb) return ra - rb;

    const pa = Number(a.priorityOrder);
    const pb = Number(b.priorityOrder);
    if (!Number.isNaN(pa) && !Number.isNaN(pb) && pa > 0 && pb > 0) return pa - pb;
    if (!Number.isNaN(pa) && pa > 0) return -1;
    if (!Number.isNaN(pb) && pb > 0) return 1;
    return 0;
  });

  const gpLabel = singleRecord
    ? formatPanchayatDisplay(singleRecord.panchayat, portalState.masterPanchayats)
    : portalState.filters.panchayat === "ALL"
      ? "सभी पंचायतें"
      : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

  const targetGpForSig = singleRecord
    ? singleRecord.panchayat
    : portalState.filters.panchayat !== "ALL"
      ? portalState.filters.panchayat
      : list[0]?.panchayat || "";
  const assignedSahayak = targetGpForSig
    ? getSahayakForPanchayat(targetGpForSig, portalState.sahayaks, portalState.masterPanchayats)
    : null;

  const showSigs = Boolean(portalState.enableDigitalSignatures);
  const showSahSig =
    showSigs &&
    assignedSahayak &&
    assignedSahayak.enableSignature !== false &&
    Boolean(assignedSahayak.signature);
  const showSupSig =
    showSigs &&
    portalState.enableSupervisorSignature !== false &&
    Boolean(portalState.supervisorSignature);
  const showBdoSig =
    showSigs && portalState.enableBdoSignature !== false && Boolean(portalState.bdoSignature);

  const sahayakSigHtml = showSahSig
    ? `<img src="${esc(assignedSahayak!.signature)}" alt="Sahayak Sign" style="max-height:42px; max-width:140px; object-fit:contain; display:block; margin-bottom:2px;" />`
    : `<div style="height:28px;"></div>`;
  const supervisorSigHtml = showSupSig
    ? `<img src="${esc(portalState.supervisorSignature)}" alt="Supervisor Sign" style="max-height:42px; max-width:140px; object-fit:contain; display:inline-block; margin-bottom:2px;" />`
    : `<div style="height:28px;"></div>`;
  const bdoSigHtml = showBdoSig
    ? `<img src="${esc(portalState.bdoSignature)}" alt="BDO Sign" style="max-height:38px; max-width:130px; object-fit:contain; display:block; margin-left:auto; margin-bottom:2px;" />`
    : `<div style="height:24px;"></div>`;

  const ROWS_PER_PDF_PAGE = 10;
  const pagesList: Array<{ startIdx: number; items: BeneficiaryRecord[] }> = [];
  for (let idx = 0; idx < list.length; idx += ROWS_PER_PDF_PAGE) {
    pagesList.push({ startIdx: idx, items: list.slice(idx, idx + ROWS_PER_PDF_PAGE) });
  }
  const totalPdfPages = pagesList.length;

  const proformaInnerHtml = pagesList
    .map((pageObj, pageIndex) => {
      const isLastPage = pageIndex === totalPdfPages - 1;
      const pageCounterHtml =
        totalPdfPages > 1
          ? `<span style="margin-left:14px; font-weight:800;">पृष्ठ- ${pageIndex + 1} / ${totalPdfPages}</span>`
          : "";

      return `
        <div class="${!isLastPage ? "pdf-page-break" : ""}" style="font-family:'Noto Sans Devanagari','Inter',sans-serif; color:#000; background:#fff; padding:4px 6px; box-sizing:border-box; ${!isLastPage ? "page-break-after:always; break-after:page;" : ""}">
          <div style="text-align:center; margin-bottom:5px;">
            <h1 style="font-size:15px; font-weight:800; margin:0 0 2px 0;">प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत प्रखंडो से आवास स्वीकृति हेतु प्रपत्र ।</h1>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; margin-bottom:5px; padding:0 4px;">
            <span>प्रखण्ड- खिजरसराय</span>
            <span>दिनांक- ${esc(todayFormatted())}${pageCounterHtml}</span>
          </div>
          <table style="width:100%; border-collapse:collapse; table-layout:auto; font-size:10px;">
            <thead>
              <tr>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">क्र०<br/>सं०</th>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">पंचायत</th>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">कोटि</th>
                <th style="border:1.2px solid #000; padding:3px 5px; background:#f3f4f6;">निबंधन संख्या</th>
                <th style="border:1.2px solid #000; padding:3px 5px; background:#f3f4f6;">लाभुक का नाम</th>
                <th style="border:1.2px solid #000; padding:3px 5px; background:#f3f4f6;">पिता/पति का नाम</th>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">Priority<br/>No.</th>
                <th style="border:1.2px solid #000; padding:3px 5px; background:#f3f4f6;">जॉब कार्ड संख्या</th>
                <th style="border:1.2px solid #000; padding:3px 5px; background:#f3f4f6;">आधार संख्या</th>
                <th style="border:1.2px solid #000; padding:3px 6px; background:#f3f4f6; min-width:175px;">Proposed Site की चौहदी</th>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">खाता<br/>खेसरा</th>
                <th style="border:1.2px solid #000; padding:3px 4px; background:#f3f4f6;">अभ्युक्ति</th>
              </tr>
            </thead>
            <tbody>
              ${pageObj.items
                .map((r, subIdx) => {
                  const globalIdx = pageObj.startIdx + subIdx;
                  return `
                    <tr style="page-break-inside:avoid; break-inside:avoid;">
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-weight:700;">${globalIdx + 1}</td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-weight:700; font-size:9px;">${esc(r.panchayat || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-weight:700; font-size:9px;">${esc(r.category || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-size:9px;">${esc(r.regNo || r.id)}</td>
                      <td style="border:1.2px solid #000; padding:2px 4px; text-align:center; font-weight:700; font-size:9.3px;">${esc(r.name || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 4px; text-align:center; font-size:9.3px;">${esc(r.father || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-weight:700;">${esc(r.priorityOrder || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 4px; text-align:center; font-size:8.8px;">${esc(r.jobCard || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 4px; text-align:center; font-size:9px;">${esc(r.aadhaarNo || "")}</td>
                      <td style="border:1.2px solid #000; padding:0; min-width:175px;">
                        <div style="display:flex; border-bottom:1px solid #000; min-height:12px; font-size:8.4px;"><span style="width:22px; border-right:1px solid #000; font-weight:800; text-align:center;">उ०-</span><span style="flex:1; padding:0 4px;">${esc(r.chauhaddiNorth || "")}</span></div>
                        <div style="display:flex; border-bottom:1px solid #000; min-height:12px; font-size:8.4px;"><span style="width:22px; border-right:1px solid #000; font-weight:800; text-align:center;">द०-</span><span style="flex:1; padding:0 4px;">${esc(r.chauhaddiSouth || "")}</span></div>
                        <div style="display:flex; border-bottom:1px solid #000; min-height:12px; font-size:8.4px;"><span style="width:22px; border-right:1px solid #000; font-weight:800; text-align:center;">पू०-</span><span style="flex:1; padding:0 4px;">${esc(r.chauhaddiEast || "")}</span></div>
                        <div style="display:flex; min-height:12px; font-size:8.4px;"><span style="width:22px; border-right:1px solid #000; font-weight:800; text-align:center;">प०-</span><span style="flex:1; padding:0 4px;">${esc(r.chauhaddiWest || "")}</span></div>
                      </td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-size:8.8px;">${esc(r.khataKhesra || "")}</td>
                      <td style="border:1.2px solid #000; padding:2px 3px; text-align:center; font-size:8.8px;">${esc(r.remarks || "योग्य")}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
          <div class="sanction-footer" style="display:flex; justify-content:space-between; align-items:flex-end; gap:20px; margin-top:8px; padding:0 6px 2px 6px; font-size:10.5px; font-weight:800; page-break-inside:avoid;">
            <div style="flex:1; text-align:left; line-height:1.25;">${sahayakSigHtml}<div>ग्रामीण आवास सहायक</div><div style="margin-top:1px; font-size:10px;">पंचायत- ${esc(gpLabel)}</div></div>
            <div style="flex:1; text-align:center; line-height:1.25;">${supervisorSigHtml}<div>ग्रामीण आवास पर्यवेक्षक</div><div style="margin-top:1px; font-size:10px;">खिजरसराय</div></div>
            <div style="flex:1; text-align:right; line-height:1.25;">${bdoSigHtml}<div>प्रखंड विकास पदाधिकारी</div><div style="margin-top:1px; font-size:10px;">खिजरसराय</div></div>
          </div>
        </div>
      `;
    })
    .join("");

  void markSanctionExported(list);
  const safeGp = String(portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat).replace(/[^A-Za-z0-9_-]/g, "_");
  const safeCat = String(portalState.filters.category === "ALL" ? "All_Cat" : portalState.filters.category).replace(/[^A-Za-z0-9_-]/g, "_");
  const fileName = `AwasPlus2_Sanction_${onlyNew ? "New_" : ""}${safeGp}_${safeCat}_${todayFormatted()}.pdf`;
  exportHtmlToPdfOrPrint(
    proformaInnerHtml,
    fileName,
    "landscape",
    1040,
    `📄 ${list.length} लाभुकों का PDF ऑटो-डाउनलोड हो रहा है...`,
  );
}

export function printAwasRejectionProforma(onlyNew = false, selectedOnly = false): void {
  const selSet = new Set(portalState.selectedRejectionIds);
  let list = filteredRecords().filter((r) => {
    if (r.status !== "ineligible") return false;
    if (selectedOnly) return selSet.has(r.id);
    if (onlyNew) return !r.rejectionExported;
    return true;
  });

  if (list.length === 0) {
    showToast(
      selectedOnly
        ? "कृपया पहले सत्यापित सूची में अयोग्य लाभुकों के चेकबॉक्स पर टिक करें"
        : onlyNew
          ? "कोई नया अयोग्य लाभुक बाकी नहीं है"
          : "इस फ़िल्टर में कोई अयोग्य (Ineligible) लाभुक नहीं मिला",
      "warn",
    );
    return;
  }

  list = [...list].sort((a, b) => (Number(a.priorityOrder) || 999999) - (Number(b.priorityOrder) || 999999));

  const gpLabel =
    portalState.filters.panchayat === "ALL"
      ? "सभी पंचायतें"
      : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

  const ROWS_PER_PAGE = 14;
  const pagesList: Array<{ startIdx: number; items: BeneficiaryRecord[] }> = [];
  for (let i = 0; i < list.length; i += ROWS_PER_PAGE) {
    pagesList.push({ startIdx: i, items: list.slice(i, i + ROWS_PER_PAGE) });
  }

  const html = pagesList
    .map((p, idx) => {
      const isLast = idx === pagesList.length - 1;
      return `
        <div class="${!isLast ? "pdf-page-break" : ""}" style="font-family:'Noto Sans Devanagari','Inter',sans-serif; color:#000; background:#fff; padding:6px; ${!isLast ? "page-break-after:always; break-after:page;" : ""}">
          <div style="text-align:center; margin-bottom:5px;">
            <h1 style="font-size:15px; font-weight:800; margin:0;">प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत आवास अस्वीकृति हेतु प्रपत्र ।</h1>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; margin-bottom:6px;">
            <span>प्रखण्ड- खिजरसराय • पंचायत- ${esc(gpLabel)}</span>
            <span>दिनांक- ${esc(todayFormatted())}${pagesList.length > 1 ? ` • पृष्ठ ${idx + 1}/${pagesList.length}` : ""}</span>
          </div>
          <table style="width:100%; border-collapse:collapse; font-size:10px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="border:1.2px solid #000; padding:4px;">क्र० सं०</th>
                <th style="border:1.2px solid #000; padding:4px;">पंचायत</th>
                <th style="border:1.2px solid #000; padding:4px;">ग्राम</th>
                <th style="border:1.2px solid #000; padding:4px;">कोटि</th>
                <th style="border:1.2px solid #000; padding:4px;">निबंधन संख्या</th>
                <th style="border:1.2px solid #000; padding:4px;">लाभुक का नाम</th>
                <th style="border:1.2px solid #000; padding:4px;">पिता/पति का नाम</th>
                <th style="border:1.2px solid #000; padding:4px;">Priority No.</th>
                <th style="border:1.2px solid #000; padding:4px;">अयोग्यता का कारण</th>
                <th style="border:1.2px solid #000; padding:4px;">अभ्युक्ति</th>
              </tr>
            </thead>
            <tbody>
              ${p.items
                .map(
                  (r, subIdx) => `
                  <tr>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${p.startIdx + subIdx + 1}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${esc(r.panchayat)}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${esc(r.village)}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${esc(r.category)}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${esc(r.regNo || r.id)}</td>
                    <td style="border:1px solid #000; padding:3px; font-weight:700;">${esc(r.name)}</td>
                    <td style="border:1px solid #000; padding:3px;">${esc(r.father)}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center;">${esc(r.priorityOrder)}</td>
                    <td style="border:1px solid #000; padding:3px;">${esc(r.rejectionReason || r.remarks || "अपात्र / अयोग्य")}</td>
                    <td style="border:1px solid #000; padding:3px; text-align:center; font-weight:700;">अयोग्य</td>
                  </tr>
                `,
                )
                .join("")}
            </tbody>
          </table>
          <div class="sanction-footer" style="display:flex; justify-content:space-between; margin-top:24px; font-size:10.5px; font-weight:800;">
            <div>ग्रामीण आवास सहायक<br/>पंचायत- ${esc(gpLabel)}</div>
            <div style="text-align:center;">ग्रामीण आवास पर्यवेक्षक<br/>खिजरसराय</div>
            <div style="text-align:right;">प्रखंड विकास पदाधिकारी<br/>खिजरसराय</div>
          </div>
        </div>
      `;
    })
    .join("");

  void markRejectionExported(list);
  const safeGp = String(portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat).replace(/[^A-Za-z0-9_-]/g, "_");
  exportHtmlToPdfOrPrint(
    html,
    `AwasPlus2_Rejection_${onlyNew ? "New_" : ""}${safeGp}_${todayFormatted()}.pdf`,
    "landscape",
    1040,
    `📄 ${list.length} अयोग्य लाभुकों का अस्वीकृति PDF डाउनलोड हो रहा है...`,
  );
}

export function printA4Report(): void {
  const list = filteredRecords();
  if (list.length === 0) {
    showToast("प्रिंट करने के लिए कोई रिकॉर्ड नहीं है", "warn");
    return;
  }
  const html = `
    <div style="font-family:'Noto Sans Devanagari','Inter',sans-serif; color:#000; background:#fff; padding:8px;">
      <h2 style="text-align:center; font-size:15px; font-weight:800; margin:0 0 4px 0;">प्रधानमंत्री आवास योजना - ग्रामीण — खिजरसराय सर्वे रिपोर्ट</h2>
      <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:700; margin-bottom:8px;">
        <span>कुल लाभुक: ${list.length}</span>
        <span>दिनांक: ${esc(todayFormatted())}</span>
      </div>
      <table style="width:100%; border-collapse:collapse; font-size:9.5px;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="border:1px solid #000; padding:3px;">क्र०</th>
            <th style="border:1px solid #000; padding:3px;">पंजीकरण सं०</th>
            <th style="border:1px solid #000; padding:3px;">नाम</th>
            <th style="border:1px solid #000; padding:3px;">पिता/पति</th>
            <th style="border:1px solid #000; padding:3px;">पंचायत</th>
            <th style="border:1px solid #000; padding:3px;">ग्राम</th>
            <th style="border:1px solid #000; padding:3px;">कोटि</th>
            <th style="border:1px solid #000; padding:3px;">जॉब कार्ड</th>
            <th style="border:1px solid #000; padding:3px;">स्थिति</th>
            <th style="border:1px solid #000; padding:3px;">टिप्पणी</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map(
              (r, i) => `
              <tr>
                <td style="border:1px solid #000; padding:2px 3px; text-align:center;">${i + 1}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.regNo || r.id)}</td>
                <td style="border:1px solid #000; padding:2px 3px; font-weight:700;">${esc(r.name)}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.father)}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.panchayat)}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.village)}</td>
                <td style="border:1px solid #000; padding:2px 3px; text-align:center;">${esc(r.category)}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.jobCard)}</td>
                <td style="border:1px solid #000; padding:2px 3px; text-align:center;">${esc(getStatusHindi(r.status))}</td>
                <td style="border:1px solid #000; padding:2px 3px;">${esc(r.remarks)}</td>
              </tr>
            `,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
  setPrintHtml(html);
  setTimeout(() => window.print(), 120);
}

function getPmaygLogoSvgHtml(): string {
  return `
    <div style="display:flex; align-items:center; gap:6px; border:1px solid #d6d3d1; border-radius:8px; padding:4px 7px; background:#fffbeb; shrink:0;">
      <svg width="34" height="32" viewBox="0 0 64 60" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <polygon points="32,4 4,26 12,26 32,11 52,26 60,26" fill="#b91c1c"/>
        <polygon points="32,11 14,25 50,25" fill="#f59e0b"/>
        <rect x="16" y="25" width="32" height="27" fill="#fef3c7" stroke="#92400e" stroke-width="2.2"/>
        <rect x="27" y="34" width="10" height="18" fill="#15803d"/>
        <rect x="19" y="31" width="5" height="6" fill="#0369a1"/>
        <rect x="40" y="31" width="5" height="6" fill="#0369a1"/>
        <rect x="8" y="52" width="48" height="4" rx="2" fill="#166534"/>
      </svg>
      <div style="line-height:1.15; text-align:left;">
        <div style="font-size:10px; font-weight:800; color:#b91c1c;">प्रधान मंत्री</div>
        <div style="font-size:9px; font-weight:800; color:#15803d;">आवास योजना-ग्रामीण</div>
        <div style="font-size:7.5px; font-weight:700; color:#1e3a8a;">Pradhan Mantri Awaas</div>
        <div style="font-size:7.5px; font-weight:700; color:#1e3a8a;">Yojana-Gramin</div>
      </div>
    </div>
  `;
}

export function printThreePageDrdaForm(recId: string): void {
  const rec = portalState.records.find((r) => r.id === recId);
  if (!rec) {
    showToast("लाभुक का विवरण नहीं मिला", "warn");
    return;
  }

  const gpDisp = formatPanchayatDisplay(rec.panchayat, portalState.masterPanchayats);
  const regVal = rec.regNo || rec.id || "";
  const benName = rec.name || "";
  const fatName = rec.father || "";
  const vilVal = rec.village || "";
  const catVal = rec.category || "";
  const prioVal = rec.priorityOrder || "";
  const jcVal = rec.jobCard || "";
  const aadhaarVal = rec.aadhaarNo || "";
  const mobVal = rec.mobile || "";
  const khataVal = rec.khataKhesra || "";
  const northVal = rec.chauhaddiNorth || "";
  const southVal = rec.chauhaddiSouth || "";
  const eastVal = rec.chauhaddiEast || "";
  const westVal = rec.chauhaddiWest || "";

  let khataPart = khataVal;
  let khesraPart = "";
  if (khataVal.includes("/")) {
    const parts = khataVal.split("/");
    khataPart = parts[0].trim();
    khesraPart = parts.slice(1).join("/").trim();
  } else if (khataVal.includes(",")) {
    const parts = khataVal.split(",");
    khataPart = parts[0].trim();
    khesraPart = parts.slice(1).join(",").trim();
  }

  const assignedSahayak = getSahayakForPanchayat(
    rec.panchayat,
    portalState.sahayaks,
    portalState.masterPanchayats,
  );
  const showSigs = Boolean(portalState.enableDigitalSignatures);
  const showSupSig =
    showSigs &&
    portalState.enableSupervisorSignature !== false &&
    Boolean(portalState.supervisorSignature);
  const showBdoSig =
    showSigs && portalState.enableBdoSignature !== false && Boolean(portalState.bdoSignature);

  const sahNameLine = assignedSahayak?.name
    ? `<div style="font-size:9px; font-weight:800; color:#065f46;">(${esc(assignedSahayak.name)})</div>`
    : "";
  const supSigImg = showSupSig
    ? `<img src="${esc(portalState.supervisorSignature)}" alt="Supervisor Sign" style="max-height:36px; max-width:125px; object-fit:contain; display:block; margin:0 auto 2px auto;" />`
    : `<div style="height:26px;"></div>`;
  const bdoSigImg = showBdoSig
    ? `<img src="${esc(portalState.bdoSignature)}" alt="BDO Sign" style="max-height:36px; max-width:125px; object-fit:contain; display:block; margin:0 auto 2px auto;" />`
    : `<div style="height:26px;"></div>`;

  const pmaygLogoHtml = getPmaygLogoSvgHtml();

  const singleFormHtml = `
    <div style="font-family:'Noto Sans Devanagari','Inter',sans-serif; color:#000; background:#fff; width:100%; box-sizing:border-box;">
      <div class="pdf-page-break" style="border:1.5px solid #000; padding:10px 14px; page-break-after:always; break-after:page; height:1035px; max-height:1035px; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1.5px solid #000; padding-bottom:6px;">
            ${pmaygLogoHtml}
            <div style="flex:1; text-align:center;">
              <div style="font-size:13.5px; font-weight:800;">कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।</div>
              <div style="font-size:11px; font-weight:800; margin-top:2px; color:#1e3a8a;">प्रधानमंत्री आवास योजना-ग्रामीण (आवास प्लस 2.0, 2024) Registration Form</div>
              <div style="font-size:10px; font-weight:700;">ग्राम सभा के द्वारा पारित योग्य लाभार्थियों का आवास +2.0 योजना का निबंधन फार्म</div>
            </div>
            <div style="width:74px; height:84px; border:1.3px solid #000; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:700; background:#fafafa;">Photo</div>
          </div>
          <div style="display:grid; grid-template-columns:1.2fr 1fr 1fr; gap:6px; margin-top:6px; font-size:10.5px; font-weight:700; background:#f8fafc; border:1px solid #cbd5e1; padding:5px 8px;">
            <div>Awaas+ ID: <span style="font-family:monospace; font-weight:800;">${esc(regVal)}</span></div>
            <div>पंचायत: <span>${esc(gpDisp)}</span></div>
            <div>ग्राम: <span>${esc(vilVal || "................")}</span></div>
            <div>वार्ड नं.: <span>................</span></div>
            <div>Session: <span>2026-27</span></div>
            <div>Priority No.: <span style="font-weight:800; color:#b45309;">${esc(prioVal || "..........")}</span> | कोटि: <span>${esc(catVal || "......")}</span></div>
          </div>
          <table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:10.3px;">
            <tr><td style="border:1px solid #000; padding:4px 7px; width:50%;"><strong>Beneficiary Name:</strong> <strong>${esc(benName)}</strong></td><td style="border:1px solid #000; padding:4px 7px;"><strong>House Hold Name:</strong> ${esc(benName)}</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Father/Husband Name:</strong> ${esc(fatName)}</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Gender:</strong> Male / Female</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Aadhar No.:</strong> <span style="font-family:monospace; font-weight:800;">${esc(aadhaarVal || "................................")}</span></td><td style="border:1px solid #000; padding:4px 7px;"><strong>Job Card No.:</strong> <span style="font-family:monospace;">${esc(jcVal || "................................")}</span></td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Mobile No:</strong> ${esc(mobVal || "................................")}</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Owner Types:</strong> Self / Joint | <strong>Relation:</strong> ..........</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Person With Disability:</strong> Yes / No</td><td style="border:1px solid #000; padding:4px 7px;"><strong>If yes %PH Types:</strong> ................................</td></tr>
            <tr><td colspan="2" style="border:1px solid #000; padding:4px 7px;"><strong>Whether any member suffering from:</strong> Leprosy [ ] Cancer [ ] HIV/AIDS [ ] None [ ✓ ]</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Whether Beneficiary wants to avail loan?</strong> Yes / No</td><td style="border:1px solid #000; padding:4px 7px;"><strong>If Yes Loan Amount:</strong> ................</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Enrolled in Mason Training?</strong> Yes / No</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Use regional house design typology?</strong> Yes / No</td></tr>
          </table>
          <div style="margin-top:6px; text-align:center; font-size:10.5px; font-weight:800; background:#f3f4f6; border:1px solid #000; border-bottom:none; padding:3px;">-:: House Site Details ::-</div>
          <table style="width:100%; border-collapse:collapse; font-size:10.3px;">
            <tr><td style="border:1px solid #000; padding:4px 7px; width:50%;"><strong>Plot No. / खाता-खेसरा:</strong> ${esc(khataVal || "................................")}</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Site Allotted By Govt:</strong> YES / NO</td></tr>
            <tr><td colspan="2" style="border:1px solid #000; padding:4px 7px;"><strong>If No, Whether Site Is Encroachment Land Of:</strong> Charagah / Pond / Common Land / No Encroachment</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>Land Survey No.:</strong> ${esc(khesraPart || khataVal || "................................")}</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Extent Of House Site (In sq. yards):</strong> ....................</td></tr>
          </table>
          <div style="margin-top:6px; text-align:center; font-size:10.5px; font-weight:800; background:#f3f4f6; border:1px solid #000; border-bottom:none; padding:3px;">-:: Bank Account Details ::-</div>
          <table style="width:100%; border-collapse:collapse; font-size:10.3px;">
            <tr><td style="border:1px solid #000; padding:4px 7px; width:50%;"><strong>Bank Name:</strong> ................................................</td><td style="border:1px solid #000; padding:4px 7px;"><strong>Branch Name:</strong> ..............................................</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 7px;"><strong>IFSC Code:</strong> ..................................................</td><td style="border:1px solid #000; padding:4px 7px;"><strong>A/C No:</strong> ......................................................</td></tr>
            <tr><td colspan="2" style="border:1px solid #000; padding:4px 7px;"><strong>Account Holder Name (As per Bank Account):</strong> ${esc(benName)}</td></tr>
          </table>
        </div>
        <div style="margin-top:6px; border-top:1.2px solid #000; padding-top:5px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; font-size:9.5px; font-weight:800; text-align:center;">
            <div style="flex:1;"><div style="height:34px;"></div><div style="border-top:1px solid #000; padding-top:3px;">लाभुक का हस्ताक्षर / अंगूठे का निशान</div></div>
            <div style="flex:1.45;">
              <div style="font-size:8.3px; font-weight:700; text-align:left; background:#f8fafc; border:1px solid #cbd5e1; padding:3px 5px; margin-bottom:4px;">⇒ लाभुक का आधार संख्या एवं खाता संख्या सही है, भौतिक सत्यापन मेरे द्वारा किया गया है, इन्हें पूर्व में आवास योजना का लाभ प्राप्त नहीं है।</div>
              <div style="height:28px;"></div>${sahNameLine}<div style="border-top:1px solid #000; padding-top:3px;">ग्रामीण आवास सहायक, ग्राम पंचायत- ${esc(gpDisp)}</div>
            </div>
            <div style="flex:1;">${supSigImg}<div style="border-top:1px solid #000; padding-top:3px;">ग्रामीण आवास पर्यवेक्षक<br/>खिजरसराय</div></div>
            <div style="flex:1;">${bdoSigImg}<div style="border-top:1px solid #000; padding-top:3px;">प्रति-हस्ताक्षर<br/>प्रखण्ड विकास पदाधिकारी, खिजरसराय</div></div>
          </div>
        </div>
      </div>

      <div class="pdf-page-break" style="border:1.5px solid #000; padding:10px 14px; page-break-after:always; break-after:page; height:1035px; max-height:1035px; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; border-bottom:1.5px solid #000; padding-bottom:6px;">
            ${pmaygLogoHtml}
            <div style="flex:1; text-align:center; font-size:12.5px; font-weight:800;">प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 अन्तर्गत प्रस्तावित आवास स्थल का नजरी नक्शा एवं चौहद्दी प्रमाण-पत्र</div>
          </div>
          <div style="margin-top:8px; font-size:11px; font-weight:800;">1. लाभार्थी एवं स्थल का सामान्य विवरण</div>
          <table style="width:100%; border-collapse:collapse; margin-top:4px; font-size:10.5px;">
            <tr><td style="border:1px solid #000; padding:4px 8px; width:50%;"><strong>लाभार्थी का नाम:</strong> ${esc(benName)}</td><td style="border:1px solid #000; padding:4px 8px;"><strong>पिता/पति का नाम:</strong> ${esc(fatName)}</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 8px;"><strong>PMAY(G) ID:</strong> <span style="font-family:monospace; font-weight:800;">${esc(regVal)}</span></td><td style="border:1px solid #000; padding:4px 8px;"><strong>वित्तीय वर्ष:</strong> 2026-27 | <strong>Priority No.:</strong> ${esc(prioVal || "-")}</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 8px;"><strong>ग्राम/टोला:</strong> ${esc(vilVal || "....................")}</td><td style="border:1px solid #000; padding:4px 8px;"><strong>ग्राम पंचायत:</strong> ${esc(gpDisp)}</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 8px;"><strong>प्रखंड:</strong> खिजरसराय</td><td style="border:1px solid #000; padding:4px 8px;"><strong>जिला:</strong> गया</td></tr>
            <tr><td style="border:1px solid #000; padding:4px 8px;"><strong>खाता सं. / खसरा सं.:</strong> ${esc(khataVal || "....................")}</td><td style="border:1px solid #000; padding:4px 8px;"><strong>प्रस्तावित आवास क्षेत्रफल:</strong> 25 वर्गमीटर / 269 वर्गफीट</td></tr>
          </table>
          <div style="margin-top:8px; font-size:11px; font-weight:800;">2. प्रस्तावित आवास स्थल का नजरी नक्शा (हस्तनिर्मित रेखाचित्र)</div>
          <div style="margin-top:5px; border:1.4px solid #000; height:215px; display:flex; flex-direction:column; justify-content:space-between; align-items:center; padding:8px 16px;">
            <div style="font-size:11.5px; font-weight:800; text-align:center;">उत्तर<br/>↑</div>
            <div style="width:100%; display:flex; justify-content:space-between; font-size:11.5px; font-weight:800;"><span>पश्चिम ←</span><span style="font-size:10.5px; color:#57534e;">(यहाँ नजरी नक्शा बनाएं)</span><span>→ पूर्व</span></div>
            <div style="font-size:11.5px; font-weight:800; text-align:center;">↓<br/>दक्षिण</div>
          </div>
          <div style="margin-top:8px; font-size:11px; font-weight:800;">3. प्रस्तावित भूमि की चौहद्दी (सीमा विवरण)</div>
          <table style="width:100%; border-collapse:collapse; margin-top:4px; font-size:10.5px; text-align:center;">
            <thead><tr style="background:#f3f4f6;"><th style="border:1.2px solid #000; padding:4px;">उत्तर (North)</th><th style="border:1.2px solid #000; padding:4px;">दक्षिण (South)</th><th style="border:1.2px solid #000; padding:4px;">पूर्व (East)</th><th style="border:1.2px solid #000; padding:4px;">पश्चिम (West)</th></tr></thead>
            <tbody><tr><td style="border:1.2px solid #000; padding:7px 5px; font-weight:700;">${esc(northVal || " ")}</td><td style="border:1.2px solid #000; padding:7px 5px; font-weight:700;">${esc(southVal || " ")}</td><td style="border:1.2px solid #000; padding:7px 5px; font-weight:700;">${esc(eastVal || " ")}</td><td style="border:1.2px solid #000; padding:7px 5px; font-weight:700;">${esc(westVal || " ")}</td></tr></tbody>
          </table>
        </div>
        <div>
          <div style="font-size:11px; font-weight:800;">4. घोषणा एवं भौतिक सत्यापन</div>
          <p style="margin:3px 0 0 0; font-size:10.3px; font-weight:600; line-height:1.45;">प्रमाणित किया जाता है कि उपरोक्त दर्शायी गई भूमि लाभार्थी के वैध स्वामित्व एवं दखल-कब्जे में है तथा भूमि विवाद से मुक्त है।</p>
          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:24px; margin-top:16px; font-size:10.5px; font-weight:800; text-align:center;">
            <div style="flex:1;"><div style="height:34px;"></div><div style="border-top:1px solid #000; padding-top:4px;">लाभार्थी के हस्ताक्षर / अंगूठे का निशान</div></div>
            <div style="flex:1;"><div style="height:28px;"></div>${sahNameLine}<div style="border-top:1px solid #000; padding-top:4px;">ग्रामीण आवास सहायक<br/>(हस्ताक्षर एवं मुहर)</div></div>
          </div>
        </div>
      </div>

      <div style="border:1.5px solid #000; padding:10px 14px; height:1035px; max-height:1035px; overflow:hidden; display:flex; flex-direction:column; justify-content:space-between; box-sizing:border-box;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; border-bottom:1.5px solid #000; padding-bottom:6px;">
            ${pmaygLogoHtml}
            <div style="flex:1; text-align:center;"><div style="font-size:12.5px; font-weight:800;">प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 सूची अन्तर्गत लाभ प्राप्त करने वाले लाभार्थी का शपथ-पत्र ।</div><div style="font-size:13px; font-weight:800; text-decoration:underline; margin-top:2px;">शपथ-पत्र</div></div>
            <div style="width:74px; height:84px; border:1.3px solid #000; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:700; background:#fafafa;">PHOTO</div>
          </div>
          <div style="margin-top:7px; font-size:10.5px; font-weight:600; line-height:1.55;">
            मैं <strong>${esc(benName || "........................................")}</strong>, पिता/पति- <strong>${esc(fatName || "........................................")}</strong>, PMAY(G) ID- <strong style="font-family:monospace;">${esc(regVal)}</strong>, कोटि- <strong>${esc(catVal || "............")}</strong>, ग्राम- <strong>${esc(vilVal || "............................")}</strong>, ग्राम पंचायत- <strong>${esc(gpDisp)}</strong>, प्रखण्ड- <strong>खिजरसराय</strong>, जिला- <strong>गया</strong> का स्थायी निवासी हूँ। मैं यह सच-सच हलफन बयान करता / करती हूँ-
          </div>
          <div style="margin:6px 0 0 0; font-size:10.2px; font-weight:600; line-height:1.45;">
            <div><strong>1.</strong> मेरे पास पक्की छत और / या पक्की दीवारों वाले मकानों नहीं है।</div>
            <div><strong>2.</strong> मेरे पास दो या दो से अधिक कमरों के मकान नहीं है।</div>
            <div><strong>3.</strong> मेरे पास मोटरयुक्त तिपहिया / चौपहिया वाहन नहीं है।</div>
            <div><strong>4.</strong> मेरे पास मशीनी तिपहिया / चौपहिया कृषि उपकरण इत्यादि नहीं है।</div>
            <div><strong>5.</strong> मेरे पास 50,000 रु० अथवा इससे अधिक ऋण सीमा वाले किसान क्रेडिट कार्ड नहीं है।</div>
            <div><strong>6.</strong> मेरे परिवार में कोई सदस्य सरकारी कर्मचारी नही है।</div>
            <div><strong>7.</strong> सरकार के पास पंजीकृत गैर-कृषि उद्यमवाले परिवार नही है।</div>
            <div><strong>8.</strong> मेरे परिवार का कोई भी सदस्य 15,000 रू० से अधिक प्रति माह नही कमा रहा है।</div>
            <div><strong>9.</strong> मेरे परिवार द्वारा कोई आयकर नही दिया जाता हैं।</div>
            <div><strong>10.</strong> मेरे परिवार द्वारा कोई व्यवसाय कर नही दिया जाता है।</div>
            <div><strong>11.</strong> मेरे परिवार के पास 2.5 एकड़ या इससे अधिक सिंचित भूमि नही है।</div>
            <div><strong>12.</strong> मेरे परिवार के पास 5 एकड़ से अधिक असिंचित भूमि नही है।</div>
            <div><strong>13.</strong> मुझे या मेरे परिवार को पूर्व मे किसी सरकारी आवास योजना अन्तर्गत लाभ प्राप्त नही हुआ है।</div>
            <div><strong>14.</strong> मुझे या मेरे परिवार में किसी सदस्य का पूर्व में कोई पक्का मकान उपलब्ध नही है।</div>
          </div>
          <div style="margin-top:5px; border:1px solid #000; padding:5px 8px; font-size:10.3px; font-weight:700; background:#fafafa;">
            <div>खाता संख्या: <strong>${esc(khataPart || "....................")}</strong> | खेसरा संख्या: <strong>${esc(khesraPart || "....................")}</strong> | रकवा: <strong>....................</strong></div>
            <div>चौहद्दी :- उत्तर: <strong>${esc(northVal || "....................")}</strong> | दक्षिण: <strong>${esc(southVal || "....................")}</strong> | पूरब: <strong>${esc(eastVal || "....................")}</strong> | पश्चिम: <strong>${esc(westVal || "....................")}</strong></div>
          </div>
        </div>
        <div>
          <div style="font-size:10.3px; font-weight:700; line-height:1.45;">मै घोषणा करता / करती हूँ कि कंडिका 01 से 14 तक उपरोक्त बिन्दु सत्य है।</div>
          <div style="display:flex; justify-content:flex-end; margin-top:20px; font-size:10.5px; font-weight:800;">
            <div><div style="height:34px;"></div><div style="border-top:1px solid #000; padding-top:4px; min-width:220px; text-align:center;">लाभार्थी का हस्ताक्षर / अंगूठा का निशान</div></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const safeId = String(regVal || rec.id).replace(/[^A-Za-z0-9_-]/g, "_");
  exportHtmlToPdfOrPrint(
    singleFormHtml,
    `DRDA_3Page_Form_${safeId}_${todayFormatted()}.pdf`,
    "portrait",
    760,
    `📄 ${benName || safeId} का 3-पेज फॉर्म PDF डाउनलोड हो रहा है...`,
  );
}

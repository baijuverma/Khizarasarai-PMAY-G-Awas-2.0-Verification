import type { Range as XlsxRange } from "xlsx-js-style";
import { buildAwaasJsonWorkbookBytes, type AwaasJsonWorkbookRow } from "./awaas-json-workbook";
import {
  filteredRecords,
  portalState,
  pushAllRecordsToFirebase,
  pushJcDirectoryToFirebase,
  pushRecordsBatchToFirebase,
  refreshLearnedVillagePrefixes,
  saveStateToLocal,
  setPortalState,
  markRejectionExported,
  markSanctionExported,
} from "@shared/db";

async function loadXlsx() {
  const mod = await import("xlsx-js-style");
  return mod.default ?? mod;
}
import {
  appendRecordActivity,
  extractFirstField,
  filterNoKhataBySubfilter,
  formatPanchayatDisplay,
  getActorName,
  getPanchayatCanonical,
  getStatusHindi,
  hasActualJobCard,
  isMasterUser,
  isWithoutKhataKhesra,
  mergeRecordsPreservingUpdates,
  normKey,
  normalizeRecord,
  nowTimeFormatted,
  showToast,
  todayFormatted,
  type BeneficiaryRecord,
  type JobCardDirectoryEntry,
} from "@shared/lib";

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadXlsxBytes(filename: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function exportExcelReport(): Promise<void> {
  const list = filteredRecords();
  if (list.length === 0) {
    showToast("डाउनलोड करने के लिए कोई डेटा नहीं है", "warn");
    return;
  }
  const XLSX = await loadXlsx();

  const rows = list.map((r, i) => ({
    "क्र. सं.": i + 1,
    "पंजीकरण संख्या (BH ID)": r.regNo || r.id,
    "लाभुक का नाम": r.name || "",
    "पिता / पति का नाम": r.father || "",
    पंचायत: r.panchayat || "",
    "ग्राम / वार्ड": r.village || "",
    कोटि: r.category || "",
    "Priority No.": r.priorityOrder || "",
    "जॉब कार्ड नंबर": r.jobCard || "",
    "आधार संख्या": r.aadhaarNo || "",
    "चौहद्दी (उत्तर)": r.chauhaddiNorth || "",
    "चौहद्दी (दक्षिण)": r.chauhaddiSouth || "",
    "चौहद्दी (पूर्व)": r.chauhaddiEast || "",
    "चौहद्दी (पश्चिम)": r.chauhaddiWest || "",
    "खाता / खेसरा": r.khataKhesra || "",
    मोबाइल: r.mobile || "",
    स्थिति: getStatusHindi(r.status),
    "कारण / टिप्पणी": r.remarks || "",
    "जांच तिथि": r.verifiedDate || "",
    "अपडेट द्वारा": r.updatedBy || "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PMAYG_Report");
  const safeGp = String(
    portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
  ).replace(/[^A-Za-z0-9_-]/g, "_");
  XLSX.writeFile(wb, `Khizarsarai_PMAYG_Report_${safeGp}_${todayFormatted()}.xlsx`);
  showToast(`📊 ${list.length} लाभुकों की Excel रिपोर्ट डाउनलोड हो गई!`);
}

/** Exports selected beneficiaries into the 2-sheet Awaas+ JSON Excel (.xlsx) format with live formulas. */
export async function exportSelectedAwaasJsonExcel(): Promise<void> {
  const selS = new Set(portalState.selectedSanctionIds);
  const selT = new Set(portalState.editingTableRows);
  const baseList = filteredRecords().filter((r) => selS.has(r.id) || selT.has(r.id));
  if (baseList.length === 0) {
    showToast("कृपया पहले सत्यापित सूची में लाभुकों को टिक (☑) करें", "warn");
    return;
  }

  const list = baseList.filter((r) => hasActualJobCard(r.jobCard));
  if (list.length === 0) {
    showToast("चयनित लाभुकों में से किसी का भी जॉब कार्ड नंबर अभी दर्ज नहीं है", "warn");
    return;
  }

  const rows: AwaasJsonWorkbookRow[] = list.map((r) => {
    const rawId = String(r.regNo || r.id || "").trim();
    const cleanAwaasId = rawId.replace(/^BH[-_\s]*/i, "").trim() || rawId;
    return {
      awaasplusId: cleanAwaasId,
      beneficiaryName: String(r.name || "").trim(),
      jobCardNumber: String(r.jobCard || "")
        .trim()
        .toUpperCase(),
    };
  });

  const XLSX = await loadXlsx();
  const bytes = buildAwaasJsonWorkbookBytes(XLSX, rows);
  downloadXlsxBytes(`AwaasPlus_JobCard_JSON_Selected_${todayFormatted()}.xlsx`, bytes);
  showToast(
    `📗 ${list.length} चयनित लाभुकों की Awaas+ JSON Excel (.xlsx) फ़ॉर्मूला सहित डाउनलोड हो गई!`,
  );
}

export function exportAwaasJsonCsv(selectedOnly = false): void {
  if (selectedOnly) {
    void exportSelectedAwaasJsonExcel();
    return;
  }
  let baseList = filteredRecords();

  if (portalState.activeTab === "verified") {
    baseList = baseList.filter((r) => r.status !== "pending");
    const sub = portalState.verifiedSubfilter;
    const todayStr = todayFormatted();
    if (sub === "today_eligible") {
      baseList = baseList.filter((r) => r.status === "eligible" && r.verifiedDate === todayStr);
    } else if (sub === "today_ineligible") {
      baseList = baseList.filter((r) => r.status === "ineligible" && r.verifiedDate === todayStr);
    } else if (sub !== "all") {
      baseList = baseList.filter((r) => r.status === sub);
    }
  } else if (portalState.activeTab === "noKhata") {
    baseList = filterNoKhataBySubfilter(
      baseList.filter((r) => isWithoutKhataKhesra(r)),
      portalState.noKhataSubfilter,
      baseList.filter((r) => Boolean(r.districtSanctioned)),
    );
  } else if (portalState.activeTab === "pending") {
    baseList = baseList.filter((r) => r.status === "pending");
  }

  const list = baseList.filter((r) => hasActualJobCard(r.jobCard));
  if (list.length === 0) {
    showToast("वर्तमान टैब / फ़िल्टर में कोई अपडेटेड जॉब कार्ड रिकॉर्ड नहीं है", "warn");
    return;
  }

  const headers = [
    "S. No.",
    "Awaasplus ID",
    "Beneficiary Name (Optional)",
    "Panchayat",
    "Village",
    "Category",
    "Job Card Number",
    "Auto JSON Code (Copy This)",
    "Status",
  ];
  const csvEscape = (v: unknown) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;

  const lines = [headers.map(csvEscape).join(",")];
  list.forEach((r, idx) => {
    const rawId = String(r.regNo || r.id || "").trim();
    const cleanAwaasId = rawId.replace(/^BH[-_\s]*/i, "").trim() || rawId;
    const jcNo = String(r.jobCard || "")
      .trim()
      .toUpperCase();
    const vilName = String(r.village || "").trim();
    const jsonCode = `{ id: "${cleanAwaasId}", jobcard: "${jcNo}", village: "${vilName.replace(/"/g, '\\"')}" },`;
    lines.push(
      [
        idx + 1,
        cleanAwaasId,
        r.name || "",
        r.panchayat || "",
        vilName,
        r.category || "",
        jcNo,
        jsonCode,
        getStatusHindi(r.status),
      ]
        .map(csvEscape)
        .join(","),
    );
  });

  const tabSuffix =
    portalState.activeTab === "verified"
      ? "Verified_"
      : portalState.activeTab === "noKhata"
        ? "BinaKhataKhesra_"
        : portalState.activeTab === "pending"
          ? "Pending_"
          : "";
  downloadCsvFile(`AwaasPlus_JobCard_JSON_${tabSuffix}${todayFormatted()}.csv`, lines.join("\r\n"));
  showToast(`📄 ${list.length} लाभुकों की Awaas+ JSON CSV डाउनलोड हो गई!`);
}

export async function exportSanctionProformaExcel(
  onlyNew = false,
  selectedOnly = false,
): Promise<void> {
  const selSet = new Set(portalState.selectedSanctionIds);
  let list = filteredRecords().filter((r) => {
    if (r.status !== "eligible") return false;
    if (selectedOnly) return selSet.has(r.id);
    if (onlyNew) return !r.sanctionExported;
    return true;
  });

  if (list.length === 0) {
    showToast(
      selectedOnly
        ? "कृपया पहले सत्यापित सूची में योग्य लाभुकों के चेकबॉक्स पर टिक करें"
        : onlyNew
          ? "कोई नया योग्य लाभुक बाकी नहीं है"
          : "इस फ़िल्टर में कोई योग्य (Eligible) लाभुक नहीं मिला",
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
    const pa = Number(a.priorityOrder) || 999999;
    const pb = Number(b.priorityOrder) || 999999;
    return pa - pb;
  });

  const gpLabel =
    portalState.filters.panchayat === "ALL"
      ? "सभी पंचायतें"
      : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

  const thinBorder = {
    top: { style: "thin", color: { rgb: "000000" } },
    bottom: { style: "thin", color: { rgb: "000000" } },
    left: { style: "thin", color: { rgb: "000000" } },
    right: { style: "thin", color: { rgb: "000000" } },
  };
  const medBorder = {
    top: { style: "medium", color: { rgb: "000000" } },
    bottom: { style: "medium", color: { rgb: "000000" } },
    left: { style: "medium", color: { rgb: "000000" } },
    right: { style: "medium", color: { rgb: "000000" } },
  };

  const titleStyle = {
    font: { name: "Noto Sans Devanagari", sz: 15, bold: true, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  };
  const metaStyle = {
    font: { name: "Noto Sans Devanagari", sz: 12, bold: true, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  };
  const thStyle = {
    font: { name: "Noto Sans Devanagari", sz: 12, bold: true, color: { rgb: "000000" } },
    fill: { fgColor: { rgb: "EDEDED" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: medBorder,
  };
  const cellCenterStyle = {
    font: { name: "Noto Sans Devanagari", sz: 11.5, bold: false, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: thinBorder,
  };
  const cellBoldCenterStyle = {
    font: { name: "Noto Sans Devanagari", sz: 11.5, bold: true, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: thinBorder,
  };
  const dirLabelStyle = {
    font: { name: "Noto Sans Devanagari", sz: 11, bold: true, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center" },
    border: thinBorder,
  };
  const dirValStyle = {
    font: { name: "Noto Sans Devanagari", sz: 11, bold: false, color: { rgb: "000000" } },
    alignment: { horizontal: "left", vertical: "center", wrapText: true },
    border: thinBorder,
  };

  const aoa: Array<Array<string | number>> = [
    [
      "प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत प्रखंडो से आवास स्वीकृति हेतु प्रपत्र ।",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    ["प्रखण्ड- खिजरसराय", "", "", "", "", "", "", "", `दिनांक- ${todayFormatted()}`, "", "", "", ""],
    [
      "क्र० सं०",
      "पंचायत",
      "कोटि",
      "निबंधन संख्या",
      "लाभुक का नाम",
      "पिता/पति का नाम",
      "Priority No.",
      "जॉब कार्ड संख्या",
      "आधार संख्या",
      "Proposed Site की चौहदी",
      "",
      "खाता खेसरा",
      "अभ्युक्ति",
    ],
  ];

  const merges: XlsxRange[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
    { s: { r: 1, c: 8 }, e: { r: 1, c: 12 } },
    { s: { r: 2, c: 9 }, e: { r: 2, c: 10 } },
  ];
  const rowHeights = [{ hpt: 30 }, { hpt: 22 }, { hpt: 30 }];

  list.forEach((r, idx) => {
    const startRow = aoa.length;
    aoa.push([
      idx + 1,
      r.panchayat || "",
      r.category || "",
      r.regNo || r.id,
      r.name || "",
      r.father || "",
      r.priorityOrder || "",
      r.jobCard || "",
      r.aadhaarNo || "",
      "उ०-",
      r.chauhaddiNorth || "",
      r.khataKhesra || "",
      r.remarks || "योग्य",
    ]);
    aoa.push(["", "", "", "", "", "", "", "", "", "द०-", r.chauhaddiSouth || "", "", ""]);
    aoa.push(["", "", "", "", "", "", "", "", "", "पू०-", r.chauhaddiEast || "", "", ""]);
    aoa.push(["", "", "", "", "", "", "", "", "", "प०-", r.chauhaddiWest || "", "", ""]);
    for (let h = 0; h < 4; h++) rowHeights.push({ hpt: 18 });
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12].forEach((colIdx) => {
      merges.push({ s: { r: startRow, c: colIdx }, e: { r: startRow + 3, c: colIdx } });
    });
  });

  aoa.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);
  rowHeights.push({ hpt: 16 });
  aoa.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);
  rowHeights.push({ hpt: 28 });

  const sigRow1 = aoa.length;
  aoa.push([
    "ग्रामीण आवास सहायक",
    "",
    "",
    "",
    "ग्रामीण आवास पर्यवेक्षक",
    "",
    "",
    "",
    "प्रखंड विकास पदाधिकारी",
    "",
    "",
    "",
    "",
  ]);
  rowHeights.push({ hpt: 22 });
  const sigRow2 = aoa.length;
  aoa.push([`पंचायत- ${gpLabel}`, "", "", "", "खिजरसराय", "", "", "", "खिजरसराय", "", "", "", ""]);
  rowHeights.push({ hpt: 20 });

  merges.push(
    { s: { r: sigRow1, c: 0 }, e: { r: sigRow1, c: 3 } },
    { s: { r: sigRow1, c: 4 }, e: { r: sigRow1, c: 7 } },
    { s: { r: sigRow1, c: 8 }, e: { r: sigRow1, c: 12 } },
    { s: { r: sigRow2, c: 0 }, e: { r: sigRow2, c: 3 } },
    { s: { r: sigRow2, c: 4 }, e: { r: sigRow2, c: 7 } },
    { s: { r: sigRow2, c: 8 }, e: { r: sigRow2, c: 12 } },
  );

  const XLSX = await loadXlsx();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = merges;
  ws["!rows"] = rowHeights;

  const dataEndRow = 3 + list.length * 4;
  for (let rIdx = 0; rIdx < aoa.length; rIdx++) {
    for (let cIdx = 0; cIdx < 13; cIdx++) {
      const addr = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
      if (!ws[addr]) ws[addr] = { t: "s", v: "" };
      if (rIdx === 0) ws[addr].s = titleStyle;
      else if (rIdx === 1) ws[addr].s = metaStyle;
      else if (rIdx === 2) ws[addr].s = thStyle;
      else if (rIdx >= 3 && rIdx < dataEndRow) {
        if (cIdx === 9) ws[addr].s = dirLabelStyle;
        else if (cIdx === 10) ws[addr].s = dirValStyle;
        else if (cIdx === 0 || cIdx === 1 || cIdx === 2 || cIdx === 4 || cIdx === 6) {
          ws[addr].s = cellBoldCenterStyle;
        } else {
          ws[addr].s = cellCenterStyle;
        }
      }
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "AwasPlus2_Sanction");
  const safeGp = String(
    portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
  ).replace(/[^A-Za-z0-9_-]/g, "_");
  const safeCat = String(
    portalState.filters.category === "ALL" ? "All_Cat" : portalState.filters.category,
  ).replace(/[^A-Za-z0-9_-]/g, "_");
  XLSX.writeFile(
    wb,
    `AwasPlus2_Sanction_Proforma_${onlyNew ? "New_" : ""}${safeGp}_${safeCat}_${todayFormatted()}.xlsx`,
  );
  void markSanctionExported(list);
  showToast(`📗 ${list.length} लाभुकों का Awas Plus 2.0 स्वीकृति प्रपत्र Excel डाउनलोड हो गया!`);
}

export async function exportRejectionProformaExcel(
  onlyNew = false,
  selectedOnly = false,
): Promise<void> {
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
          : "इस फ़िल्टर में कोई अयोग्य लाभुक नहीं मिला",
      "warn",
    );
    return;
  }

  list = [...list].sort(
    (a, b) => (Number(a.priorityOrder) || 999999) - (Number(b.priorityOrder) || 999999),
  );

  const gpLabel =
    portalState.filters.panchayat === "ALL"
      ? "सभी पंचायतें"
      : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

  const aoa: Array<Array<string | number>> = [
    [
      "प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत आवास अस्वीकृति हेतु प्रपत्र ।",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    ["प्रखण्ड- खिजरसराय", "", "", "", "", "", `दिनांक- ${todayFormatted()}`, "", "", ""],
    [
      "क्र० सं०",
      "पंचायत",
      "ग्राम",
      "कोटि",
      "निबंधन संख्या",
      "लाभुक का नाम",
      "पिता/पति का नाम",
      "Priority No.",
      "अयोग्यता का कारण",
      "अभ्युक्ति",
    ],
  ];

  list.forEach((r, idx) => {
    aoa.push([
      idx + 1,
      r.panchayat || "",
      r.village || "",
      r.category || "",
      r.regNo || r.id,
      r.name || "",
      r.father || "",
      r.priorityOrder || "",
      r.rejectionReason || r.remarks || "अपात्र / अयोग्य",
      "अयोग्य",
    ]);
  });

  const sigRow1 = aoa.length + 2;
  aoa.push(["", "", "", "", "", "", "", "", "", ""]);
  aoa.push(["", "", "", "", "", "", "", "", "", ""]);
  aoa.push([
    "ग्रामीण आवास सहायक",
    "",
    "",
    "ग्रामीण आवास पर्यवेक्षक",
    "",
    "",
    "प्रखंड विकास पदाधिकारी",
    "",
    "",
    "",
  ]);
  aoa.push([`पंचायत- ${gpLabel}`, "", "", "खिजरसराय", "", "", "खिजरसराय", "", "", ""]);

  const XLSX = await loadXlsx();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 1, c: 6 }, e: { r: 1, c: 9 } },
    { s: { r: sigRow1, c: 0 }, e: { r: sigRow1, c: 2 } },
    { s: { r: sigRow1, c: 3 }, e: { r: sigRow1, c: 5 } },
    { s: { r: sigRow1, c: 6 }, e: { r: sigRow1, c: 9 } },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "AwasPlus2_Rejection");
  const safeGp = String(
    portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
  ).replace(/[^A-Za-z0-9_-]/g, "_");
  const safeCat = String(
    portalState.filters.category === "ALL" ? "All_Cat" : portalState.filters.category,
  ).replace(/[^A-Za-z0-9_-]/g, "_");
  XLSX.writeFile(
    wb,
    `AwasPlus2_Rejection_Proforma_${onlyNew ? "New_" : ""}${safeGp}_${safeCat}_${todayFormatted()}.xlsx`,
  );
  void markRejectionExported(list);
  showToast(`📕 ${list.length} अयोग्य लाभुकों का अस्वीकृति प्रपत्र Excel डाउनलोड हो गया!`);
}

export async function handleExcelImportFile(file: File | undefined): Promise<void> {
  if (!file || !isMasterUser(portalState.auth)) return;
  try {
    const lower = file.name.toLowerCase();
    let incoming: BeneficiaryRecord[] = [];

    if (lower.endsWith(".json")) {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const rawArr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.records)
          ? parsed.records
          : Object.values(
              (parsed.recordsMap || parsed.records || parsed || {}) as Record<string, unknown>,
            );
      incoming = rawArr
        .map((r, i) => normalizeRecord(r, i, portalState.masterPanchayats))
        .filter((r): r is BeneficiaryRecord => r !== null);
    } else {
      const XLSX = await loadXlsx();
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: "" });
      let headerIdx = matrix.findIndex(
        (row) =>
          Array.isArray(row) &&
          row.some((c) =>
            /reg\s*id|registration|beneficiary|panchayat|priority/i.test(String(c || "")),
          ),
      );
      if (headerIdx < 0) headerIdx = 0;
      const headers = (matrix[headerIdx] || []).map((h, i) => String(h || "").trim() || `COL_${i}`);
      const rows: Record<string, unknown>[] = [];
      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const rowArr = matrix[r] || [];
        if (!rowArr.some((cell) => String(cell || "").trim() !== "")) continue;
        const obj: Record<string, unknown> = {};
        headers.forEach((h, cIdx) => {
          obj[h] = rowArr[cIdx] != null ? rowArr[cIdx] : "";
        });
        rows.push(obj);
      }
      incoming = rows
        .map((r, i) => normalizeRecord(r, i, portalState.masterPanchayats))
        .filter((r): r is BeneficiaryRecord => r !== null);
    }

    if (incoming.length === 0) {
      showToast("फ़ाइल में कोई मान्य लाभुक रिकॉर्ड नहीं मिला", "warn");
      return;
    }

    const merged = mergeRecordsPreservingUpdates(portalState.records, incoming);
    setPortalState("records", merged);
    refreshLearnedVillagePrefixes();
    saveStateToLocal();
    await pushAllRecordsToFirebase();
    showToast(`✅ ${incoming.length} लाभुक मर्ज हो गए (कुल: ${merged.length})`);
  } catch (err) {
    console.error("Import failed:", err);
    showToast("फ़ाइल पढ़ने में त्रुटि आई — सही Excel/CSV/JSON चुनें", "error");
  }
}

export async function handleJobCardIdExcelFile(file: File | undefined): Promise<void> {
  if (!file || !isMasterUser(portalState.auth)) return;
  try {
    const XLSX = await loadXlsx();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: "" });
    let headerIdx = matrix.findIndex(
      (row) =>
        Array.isArray(row) &&
        row.some((c) => /reg\s*id|registration|priority|job\s*card/i.test(String(c || ""))),
    );
    if (headerIdx < 0) headerIdx = 0;
    const headers = (matrix[headerIdx] || []).map((h, i) => String(h || "").trim() || `COL_${i}`);
    const rows: Record<string, unknown>[] = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const rowArr = matrix[r] || [];
      if (!rowArr.some((cell) => String(cell || "").trim() !== "")) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, cIdx) => {
        const key = obj[h] !== undefined ? `${h}_2` : h;
        obj[key] = rowArr[cIdx] != null ? rowArr[cIdx] : "";
      });
      rows.push(obj);
    }

    const updateMap = new Map<string, Record<string, string>>();
    for (const row of rows) {
      const idVal = extractFirstField(row, [
        "Reg ID",
        "regNo",
        "reg",
        "bhId",
        "id",
        "registrationNo",
        "पंजीकरण संख्या",
      ]);
      const jcVal = extractFirstField(row, [
        "jobCard",
        "jc",
        "jobCardNo",
        "जॉब कार्ड",
        "जॉब कार्ड नंबर",
      ]).toUpperCase();
      const prioVal = extractFirstField(row, [
        "Priority",
        "priorityOrder",
        "priority",
        "rank",
        "प्राथमिकता क्रम",
        "प्राथमिकता",
      ]);
      const eligNote = extractFirstField(row, ["Eligible for Sanction", "Eligible_For_Sanction"]);
      const geoVal = extractFirstField(row, ["Geo Tagged", "Geo_Tagged"]);
      const jcMapVal = extractFirstField(row, [
        "Job Card No. Mapped & Verified",
        "Job Card No Mapped & Verified",
        "JC_Mapped_Verified",
      ]);
      const seedVal = extractFirstField(row, ["Aadhaar Seeding", "Aadhaar_Seeding"]);
      const vbgVal = extractFirstField(row, ["Aadhaar Matched With VBGRAMG", "Aadhaar_VBGRAMG"]);
      const dup1Val = extractFirstField(row, [
        "Aadhaar Not Duplicate With PMAYG",
        "Aadhaar Not Duplicate With PMA",
        "Aadhaar_Not_Dup1",
      ]);
      const dup2Val = extractFirstField(row, [
        "Aadhaar Not Duplicate With PMAY_2",
        "Aadhaar Not Duplicate With PMAY",
        "Aadhaar_Not_Dup2",
      ]);
      const ekycVal = extractFirstField(row, ["e-KYC Done", "eKYC Done", "eKYC_Done"]);
      const aiVal = extractFirstField(row, ["AI Validation", "AI_Validation"]);
      const grVal = extractFirstField(row, [
        "Current Status (Green/Red)",
        "Current Status",
        "Green_Red_Status",
      ]);

      if (
        idVal &&
        (hasActualJobCard(jcVal) || prioVal || eligNote || grVal || geoVal || jcMapVal)
      ) {
        updateMap.set(normKey(idVal), {
          jc: hasActualJobCard(jcVal) ? jcVal : "",
          prio: prioVal,
          eligNote,
          geoVal,
          jcMapVal,
          seedVal,
          vbgVal,
          dup1Val,
          dup2Val,
          ekycVal,
          aiVal,
          grVal,
        });
      }
    }

    const actor = getActorName(portalState.auth, portalState.sahayaks);
    const timeStr = nowTimeFormatted();
    const stamp = `${todayFormatted()} ${timeStr}`;
    const changedRecords: BeneficiaryRecord[] = [];
    const nextRecords = portalState.records.map((r) => {
      const info = updateMap.get(normKey(r.regNo)) || updateMap.get(normKey(r.id));
      if (!info) return r;
      const next = { ...r };
      let changed = false;
      const changedLabels: string[] = [];
      let jcOrPrioChanged = false;
      const setIfDiff = (key: keyof BeneficiaryRecord, val: string, label?: string) => {
        if (val && String(next[key] || "") !== val) {
          (next as Record<string, unknown>)[key] = val;
          changed = true;
          if (label && !changedLabels.includes(label)) {
            changedLabels.push(label);
          }
          if (key === "jobCard" || key === "priorityOrder") {
            jcOrPrioChanged = true;
          }
        }
      };
      setIfDiff("jobCard", info.jc, "जॉब कार्ड");
      setIfDiff("priorityOrder", info.prio, "Priority No.");
      setIfDiff("eligSanctionNote", info.eligNote, "8-पॉइंट स्टेटस");
      setIfDiff("geoTagged", info.geoVal, "8-पॉइंट स्टेटस");
      setIfDiff("jcMappedVerified", info.jcMapVal, "8-पॉइंट स्टेटस");
      setIfDiff("aadhaarSeeding", info.seedVal, "8-पॉइंट स्टेटस");
      setIfDiff("aadhaarVbgramg", info.vbgVal, "8-पॉइंट स्टेटस");
      setIfDiff("aadhaarNotDup1", info.dup1Val, "8-पॉइंट स्टेटस");
      setIfDiff("aadhaarNotDup2", info.dup2Val, "8-पॉइंट स्टेटस");
      setIfDiff("eKycDone", info.ekycVal, "8-पॉइंट स्टेटस");
      setIfDiff("aiValidation", info.aiVal, "8-पॉइंट स्टेटस");
      setIfDiff("greenRedStatus", info.grVal, "8-पॉइंट स्टेटस");
      if (changed) {
        const logged = appendRecordActivity(
          r,
          {
            by: actor,
            at: stamp,
            action: `Excel से डेटा अपडेट (${changedLabels.join(", ")})`,
          },
          { markDataFilled: jcOrPrioChanged },
        );
        const finalRec: BeneficiaryRecord = {
          ...next,
          activityLog: logged.activityLog,
          dataFilledBy: logged.dataFilledBy,
          dataFilledAt: logged.dataFilledAt,
          updatedBy: actor,
          updatedTime: timeStr,
        };
        changedRecords.push(finalRec);
        return finalRec;
      }
      return next;
    });

    if (changedRecords.length === 0) {
      showToast("किसी भी ID का नया विवरण / Priority / जॉब कार्ड मैच नहीं हुआ", "warn");
      return;
    }

    setPortalState("records", nextRecords);
    refreshLearnedVillagePrefixes();
    saveStateToLocal();
    await pushRecordsBatchToFirebase(changedRecords);
    showToast(`✅ ${changedRecords.length} लाभुकों की Priority / जॉब कार्ड सफलतापूर्वक अपडेट हो गई!`);
  } catch (err) {
    console.error("Job Card / Priority ID import failed:", err);
    showToast("Excel पढ़ने में त्रुटि आई", "error");
  }
}

export async function handleJobCardDirectoryFile(file: File | undefined): Promise<void> {
  if (!file || !isMasterUser(portalState.auth)) return;
  try {
    const nameLower = file.name.toLowerCase();
    const parsedEntries: JobCardDirectoryEntry[] = [];

    if (nameLower.endsWith(".html") || nameLower.endsWith(".htm")) {
      const htmlText = await file.text();
      const doc = new DOMParser().parseFromString(htmlText, "text/html");
      let detectedGp = "";
      const bodyText = doc.body ? (doc.body.textContent ?? "") : "";
      const gpMatch = bodyText.match(/Panchayat\s*:\s*([A-Za-z\u0900-\u097F\s]+)/i);
      if (gpMatch?.[1]) {
        detectedGp = getPanchayatCanonical(gpMatch[1].trim(), "", portalState.masterPanchayats);
      }
      const lastFatherByJc = new Map<string, string>();
      let lastFatherOverall = "";

      doc.querySelectorAll("tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("td")).map((td) =>
          String(td.textContent || "")
            .replace(/\u00a0/g, " ")
            .replace(/\s+/g, " ")
            .trim(),
        );
        const jcIdx = cells.findIndex((c) => /^BH-\d{2}-\d{3}-\d{3}-/i.test(c));
        if (jcIdx >= 0) {
          const jc = cells[jcIdx].toUpperCase();
          const hoh = (cells[1] || "").replace(/\*+$/, "").trim();
          const applicant = (cells[3] || "").replace(/\*+$/, "").trim();
          const name = applicant || hoh || (cells[jcIdx + 1] || "").replace(/\*+$/, "").trim();
          let father = (cells[4] || "").replace(/\*+$/, "").trim();
          if (!father && jcIdx >= 4) {
            father = lastFatherByJc.get(jc) || lastFatherOverall || "";
          } else if (father) {
            lastFatherByJc.set(jc, father);
            lastFatherOverall = father;
          }
          const isDeleted = /deleted\s+w\.e\.f\./i.test(cells[10] || "");
          if (hasActualJobCard(jc) && name) {
            parsedEntries.push({
              jobCard: jc,
              name: isDeleted ? `${name} (Deleted)` : name,
              father,
              panchayat: detectedGp || getPanchayatCanonical("", jc, portalState.masterPanchayats),
              village: "",
            });
          }
        }
      });
    } else {
      const XLSX = await loadXlsx();
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });
      for (const row of rows) {
        const jc = extractFirstField(row, [
          "jobCard",
          "jc",
          "jobCardNo",
          "job_card",
          "जॉब कार्ड",
          "जॉब कार्ड नंबर",
        ]).toUpperCase();
        if (!hasActualJobCard(jc)) continue;
        parsedEntries.push({
          jobCard: jc,
          name: extractFirstField(row, [
            "name",
            "headName",
            "beneficiaryName",
            "applicantName",
            "नाम",
            "लाभुक का नाम",
          ]),
          father: extractFirstField(row, [
            "father",
            "fatherName",
            "husbandName",
            "पिता/पति",
            "पिता का नाम",
          ]),
          panchayat: getPanchayatCanonical(
            extractFirstField(row, ["panchayat", "gp", "पंचायत"]),
            jc,
            portalState.masterPanchayats,
          ),
          village: extractFirstField(row, ["village", "vil", "ग्राम"]),
        });
      }
    }

    if (parsedEntries.length === 0) {
      showToast("इस फ़ाइल में कोई जॉब कार्ड सूची (BH-07-004-...) नहीं मिली", "warn");
      return;
    }

    await pushJcDirectoryToFirebase(parsedEntries);
    showToast(`📂 ${parsedEntries.length} जॉब कार्ड Dropdown डायरेक्टरी में जुड़ गए`);
  } catch (err) {
    console.error("Job Card directory import failed:", err);
    showToast("जॉब कार्ड डायरेक्टरी फ़ाइल पढ़ने में त्रुटि आई", "error");
  }
}

function stripBhPrefixNorm(raw: string): string {
  const cleaned = String(raw || "").trim();
  const stripped = cleaned.replace(/^BH[-_\s]*/i, "").trim();
  return normKey(stripped || cleaned);
}

/** Filters all portal records against an uploaded House Sanction Excel/CSV list and marks matches as District Sanctioned ("जिला से स्वीकृत"). */
export async function handleHouseSanctionExcelFile(file: File | undefined): Promise<void> {
  if (!file || !isMasterUser(portalState.auth)) return;
  try {
    const XLSX = await loadXlsx();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: "" });

    let headerIdx = matrix.findIndex(
      (row) =>
        Array.isArray(row) &&
        row.some((c) =>
          /reg\s*id|reg\s*no|registration|awaas\s*plus|awaasplus|bh\s*id|निबंधन|पंजीकरण|beneficiary\s*id/i.test(
            String(c || ""),
          ),
        ),
    );
    if (headerIdx < 0) headerIdx = 0;

    const headers = (matrix[headerIdx] || []).map((h, i) => String(h || "").trim() || `COL_${i}`);
    const idCandidates = new Set<string>();
    const idFieldNames = [
      "Reg ID",
      "regNo",
      "reg",
      "Registration No",
      "Registration Number",
      "Registration_No",
      "Reg No",
      "Reg. No.",
      "BH ID",
      "bhId",
      "Awaasplus ID",
      "AwaasPlus ID",
      "awaasplusId",
      "Ben ID",
      "Beneficiary ID",
      "id",
      "पंजीकरण संख्या",
      "निबंधन संख्या",
      "आवास प्लस ID",
    ];

    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const rowArr = matrix[r] || [];
      if (!rowArr.some((cell) => String(cell ?? "").trim() !== "")) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, cIdx) => {
        const key = obj[h] !== undefined ? `${h}_2` : h;
        obj[key] = rowArr[cIdx] !== null && rowArr[cIdx] !== undefined ? rowArr[cIdx] : "";
      });

      let idVal = extractFirstField(obj, idFieldNames);
      if (!idVal) {
        for (const cell of rowArr) {
          const text = String(cell ?? "").trim();
          if (/^BH[-_\s]?\d{6,}$/i.test(text) || /^\d{8,12}$/.test(text)) {
            idVal = text;
            break;
          }
        }
      }

      if (idVal) {
        const k1 = normKey(idVal);
        if (k1) idCandidates.add(k1);
        const k2 = stripBhPrefixNorm(idVal);
        if (k2) idCandidates.add(k2);
      }
    }

    if (idCandidates.size === 0) {
      showToast("Excel में कोई मान्य पंजीकरण / Awaasplus ID नहीं मिली", "warn");
      return;
    }

    const recordKeys = (r: BeneficiaryRecord): string[] => {
      const out: string[] = [];
      for (const raw of [r.regNo, r.id]) {
        if (!raw) continue;
        const k1 = normKey(raw);
        if (k1) out.push(k1);
        const k2 = stripBhPrefixNorm(raw);
        if (k2 && k2 !== k1) out.push(k2);
      }
      return out;
    };

    const actor = getActorName(portalState.auth, portalState.sahayaks);
    const dateStr = todayFormatted();
    const timeStr = nowTimeFormatted();
    const stamp = `${dateStr} ${timeStr}`;

    const matchedKeys = new Set<string>();
    const changedRecords: BeneficiaryRecord[] = [];
    const changedIds = new Set<string>();
    let alreadySanctionedCount = 0;

    const nextRecords = portalState.records.map((r) => {
      const keys = recordKeys(r);
      const hitKey = keys.find((k) => idCandidates.has(k));
      if (!hitKey) return r;

      for (const k of keys) matchedKeys.add(k);
      if (r.districtSanctioned) {
        alreadySanctionedCount++;
        return r;
      }

      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: "Excel से जिला स्वीकृत मार्क (House Sanction List)",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        districtSanctioned: true,
        sentToDrda: true,
        holdFromDrda: false,
        status: r.status === "pending" ? "eligible" : r.status,
        verifiedDate: r.verifiedDate || dateStr,
        remarks: r.remarks || "योग्य",
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changedRecords.push(next);
      changedIds.add(next.id);
      return next;
    });

    if (changedRecords.length === 0) {
      showToast(
        alreadySanctionedCount > 0
          ? `सभी ${alreadySanctionedCount} मैच हुए लाभुक पहले से 'जिला से स्वीकृत' हैं`
          : "Excel की कोई भी ID पोर्टल के डेटा से मैच नहीं हुई",
        "warn",
      );
      return;
    }

    setPortalState("records", nextRecords);
    setPortalState("selectedSanctionIds", (prev) => prev.filter((id) => !changedIds.has(id)));
    saveStateToLocal();
    await pushRecordsBatchToFirebase(changedRecords);

    const uniqueRawIds = new Set<string>();
    for (const k of idCandidates) uniqueRawIds.add(stripBhPrefixNorm(k));
    const uniqueMatchedIds = new Set<string>();
    for (const k of matchedKeys) uniqueMatchedIds.add(stripBhPrefixNorm(k));
    const notFoundCount = Math.max(0, uniqueRawIds.size - uniqueMatchedIds.size);

    const extras: string[] = [];
    if (alreadySanctionedCount > 0) extras.push(`पहले से स्वीकृत: ${alreadySanctionedCount}`);
    if (notFoundCount > 0) extras.push(`डेटा में नहीं मिलीं: ${notFoundCount}`);

    showToast(
      `🏛️ ${changedRecords.length} लाभुक 'जिला से स्वीकृत' में अपडेट हो गए${extras.length > 0 ? ` (${extras.join(", ")})` : ""}!`,
      "success",
    );
  } catch (err) {
    console.error("House sanction Excel import failed:", err);
    showToast("हाउस स्वीकृति Excel पढ़ने में त्रुटि आई", "error");
  }
}

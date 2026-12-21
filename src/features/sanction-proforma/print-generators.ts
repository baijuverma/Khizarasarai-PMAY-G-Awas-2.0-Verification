import type { TypstCompiler } from "@myriaddreamin/typst.ts";
import {
  filteredRecords,
  markRejectionExported,
  markSanctionExported,
  portalState,
} from "@shared/db";
import {
  formatPanchayatDisplay,
  getPanchayatCanonical,
  getPanchayatInfo,
  getSahayakForPanchayat,
  getStatusHindi,
  normKey,
  showToast,
  todayFormatted,
  type BeneficiaryRecord,
} from "@shared/lib";
import { getTypstCompiler } from "@shared/pdf";
import { pdfGenerating, setPdfGenerating } from "./pdf-state";

export { pdfGenerating };

const PMAYG_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="36" viewBox="0 0 112 36">
  <rect x="0.5" y="0.5" width="111" height="35" fill="#fffbeb" stroke="#d6d3d1" stroke-width="0.9"/>
  <rect x="6" y="14" width="18" height="15" fill="#fef3c7" stroke="#92400e" stroke-width="1"/>
  <rect x="12" y="19" width="6" height="10" fill="#15803d"/>
  <polyline points="4,15 15,5 26,15" fill="none" stroke="#b91c1c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="31" y="13" font-size="7.5" font-weight="700" fill="#b91c1c" font-family="Noto Sans Devanagari, sans-serif">प्रधान मंत्री</text>
  <text x="31" y="23" font-size="6.8" font-weight="700" fill="#15803d" font-family="Noto Sans Devanagari, sans-serif">आवास योजना-ग्रामीण</text>
  <text x="31" y="32" font-size="6.5" font-weight="700" fill="#1e3a8a" font-family="Noto Sans Devanagari, sans-serif">PMAY - Gramin</text>
</svg>`;

const CHECK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12"><polyline points="2,6.5 5,9.5 10.5,3" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_UP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12"><path d="M6 10.5V2M6 2L2.5 5.5M6 2L9.5 5.5" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_DOWN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12"><path d="M6 1.5V10M6 10L2.5 6.5M6 10L9.5 6.5" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_LEFT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12"><path d="M10.5 6H2M2 6L5.5 2.5M2 6L5.5 9.5" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_RIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12"><path d="M1.5 6H10M10 6L6.5 2.5M10 6L6.5 9.5" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => window.setTimeout(resolve, 0));
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

export function preloadPdfEngine(): Promise<TypstCompiler> {
  return getTypstCompiler();
}

function typStr(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return JSON.stringify(cleaned);
}

function typTextCell(raw: unknown, opts?: { bold?: boolean }): string {
  const lit = typStr(raw);
  return opts?.bold ? `#text(weight: "bold")[#${lit}]` : `#${lit}`;
}

function dataUrlToBytes(
  dataUrl: string | undefined,
): { ext: "png" | "jpg"; bytes: Uint8Array } | null {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const base64 = dataUrl.split(",")[1];
    if (!base64) return null;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const ext = dataUrl.includes("image/png") ? "png" : "jpg";
    return { ext, bytes };
  } catch {
    return null;
  }
}

function mapSignatureShadow(
  compiler: TypstCompiler,
  baseName: string,
  dataUrl: string | undefined,
): string | null {
  const parsed = dataUrlToBytes(dataUrl);
  if (!parsed) return null;
  const shadowPath = `/${baseName}.${parsed.ext}`;
  compiler.mapShadow(shadowPath, parsed.bytes);
  return shadowPath;
}

const A4_LANDSCAPE_W_PT = 841.89;
const A4_LANDSCAPE_H_PT = 595.28;
const PROFORMA_MARGIN_X_PT = 20;
const PROFORMA_MARGIN_TOP_PT = 16;
const PROFORMA_MARGIN_BOTTOM_PT = 34;
const PROFORMA_FOOTER_DESCENT_PT = 11;
const PROFORMA_CONTENT_W_PT = A4_LANDSCAPE_W_PT - PROFORMA_MARGIN_X_PT * 2;

/** Picks top visually widest unique strings so Typst can measure exact glyph widths in O(1). */
function pickCandidateStrings(values: ReadonlyArray<unknown>, limit = 3): string[] {
  const uniq = new Set<string>();
  for (const v of values) {
    const cleaned = String(v ?? "")
      .replace(/\r?\n/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) uniq.add(cleaned);
  }
  const scored = [...uniq].map((s) => {
    let score = 0;
    for (const ch of s) {
      if (ch >= "A" && ch <= "Z") score += 1.25;
      else if (ch >= "\u0900" && ch <= "\u097F") score += 1.15;
      else if (ch === " ") score += 0.5;
      else score += 1.0;
    }
    return { s, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}

function typTextArray(items: string[], bold = false): string {
  if (items.length === 0) return "()";
  const nodes = items.map((s) =>
    bold ? `text(weight: "bold")[#(${typStr(s)})]` : `text[#(${typStr(s)})]`,
  );
  return `(${nodes.join(", ")}${nodes.length === 1 ? "," : ""})`;
}

function buildSignatureBlockTypst(opts: {
  gpLabel: string;
  sahSigPath: string | null;
  supSigPath: string | null;
  bdoSigPath: string | null;
  bottomMarginPt?: number;
}): string {
  const bottomMarginPt = opts.bottomMarginPt ?? PROFORMA_MARGIN_BOTTOM_PT;
  const sigExpr = (path: string | null, heightExpr: string) =>
    path
      ? `image(${JSON.stringify(path)}, height: ${heightExpr}, fit: "contain")`
      : `v(${heightExpr})`;

  return `
#context {
  let y = here().position().y
  let avail = ${A4_LANDSCAPE_H_PT}pt - ${bottomMarginPt}pt - y
  let gap = if avail >= 60pt { 10pt } else if avail >= 45pt { 6pt } else { 4pt }
  let sigH = if avail >= 60pt { 24pt } else if avail >= 45pt { 18pt } else { 15pt }
  let lblSize = if avail >= 45pt { 8.2pt } else { 7.4pt }
  v(gap)
  block(breakable: false, width: 100%)[
    #metadata(here().page()) <sig-start>
    #set text(weight: "bold", size: lblSize)
    #grid(
      columns: (1fr, 1fr, 1fr),
      gutter: 12pt,
      align(left)[
        #${sigExpr(opts.sahSigPath, "sigH")}
        #v(1pt)
        #("ग्रामीण आवास सहायक") #linebreak()
        #(${typStr(`पंचायत- ${opts.gpLabel}`)})
      ],
      align(center)[
        #${sigExpr(opts.supSigPath, "sigH")}
        #v(1pt)
        #("ग्रामीण आवास पर्यवेक्षक") #linebreak()
        #("खिजरसराय")
      ],
      align(right)[
        #${sigExpr(opts.bdoSigPath, "sigH")}
        #v(1pt)
        #("प्रखंड विकास पदाधिकारी") #linebreak()
        #("खिजरसराय")
      ],
    )
    #metadata(here().page()) <sig-end>
  ]
}
`;
}

async function compileTypstToPdf(compiler: TypstCompiler, source: string): Promise<Uint8Array> {
  await compiler.reset();
  compiler.addSource("/main.typ", source);
  const compiled = await compiler.compile({
    mainFilePath: "/main.typ",
    format: 1,
  });
  if (!compiled.result || compiled.result.byteLength === 0) {
    const diagText = compiled.diagnostics
      ? JSON.stringify(compiled.diagnostics)
      : "No binary PDF output";
    throw new Error(`Typst compile failed: ${diagText}`);
  }
  return compiled.result;
}

/** Compiles a multi-row proforma and moves the last row with signatures if signatures spill onto an empty page. */
async function compileProformaWithSignatureGuard(
  compiler: TypstCompiler,
  buildTypst: (splitLastRow: boolean) => string,
  rowCount: number,
): Promise<Uint8Array> {
  await compiler.reset();
  compiler.addSource("/main.typ", buildTypst(false));

  let needsSplit = false;
  let singlePassPdf: Uint8Array | null = null;

  await compiler.runWithWorld({ mainFilePath: "/main.typ" }, async (world) => {
    const compiled = await world.compile({ diagnostics: "full" });
    if (compiled.hasError) {
      const diagText = compiled.diagnostics
        ? JSON.stringify(compiled.diagnostics)
        : "Compile error";
      throw new Error(`Typst compile failed: ${diagText}`);
    }
    if (rowCount >= 2) {
      const lastRows = (await world.query({ selector: "<last-row>" })) as Array<{ value?: number }>;
      const sigEnds = (await world.query({ selector: "<sig-end>" })) as Array<{ value?: number }>;
      const lastRowPage = lastRows[lastRows.length - 1]?.value;
      const sigEndPage = sigEnds[0]?.value;
      if (
        typeof lastRowPage === "number" &&
        typeof sigEndPage === "number" &&
        lastRowPage < sigEndPage
      ) {
        needsSplit = true;
        return;
      }
    }
    const pdfRes = await world.pdf({ diagnostics: "full" });
    if (!pdfRes.result || pdfRes.result.byteLength === 0) {
      const diagText = pdfRes.diagnostics
        ? JSON.stringify(pdfRes.diagnostics)
        : "No binary PDF output";
      throw new Error(`Typst PDF export failed: ${diagText}`);
    }
    singlePassPdf = pdfRes.result;
  });

  if (needsSplit) {
    return compileTypstToPdf(compiler, buildTypst(true));
  }
  if (!singlePassPdf) {
    throw new Error("Typst PDF export produced empty output");
  }
  return singlePassPdf;
}

function sanitizeFileToken(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

function resolveSelectedGpLabel(list: BeneficiaryRecord[]): string {
  if (portalState.filters.panchayat !== "ALL") {
    const canon = getPanchayatCanonical(
      portalState.filters.panchayat,
      undefined,
      portalState.masterPanchayats,
    );
    const info = getPanchayatInfo(canon, portalState.masterPanchayats);
    return sanitizeFileToken(info.code || canon || portalState.filters.panchayat, "GP");
  }

  const uniqueGps = new Set<string>();
  for (const rec of list) {
    const canon = getPanchayatCanonical(rec.panchayat, rec.jobCard, portalState.masterPanchayats);
    const info = getPanchayatInfo(canon, portalState.masterPanchayats);
    uniqueGps.add(sanitizeFileToken(info.code || canon || rec.panchayat, "GP"));
  }

  const gpList = Array.from(uniqueGps);
  if (gpList.length === 1) return gpList[0];
  if (gpList.length > 1 && gpList.length <= 3) return gpList.sort().join("-");
  return "All_GP";
}

function buildProformaPdfFileName(opts: {
  kind: "Sanction" | "Rejection";
  list: BeneficiaryRecord[];
  onlyNew: boolean;
  selectedOnly: boolean;
  includeCategory?: boolean;
}): string {
  const datePart = todayFormatted();
  if (opts.selectedOnly) {
    const gpPart = resolveSelectedGpLabel(opts.list);
    const catPart =
      opts.includeCategory && portalState.filters.category !== "ALL"
        ? `_${sanitizeFileToken(portalState.filters.category, "Cat")}`
        : "";
    return `AwasPlus2_${opts.kind}_Selected_${gpPart}_${opts.list.length}${catPart}_${datePart}.pdf`;
  }

  const safeGp = sanitizeFileToken(
    portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
    "All_GP",
  );
  const newPrefix = opts.onlyNew ? "New_" : "";
  if (opts.includeCategory) {
    const safeCat = sanitizeFileToken(
      portalState.filters.category === "ALL" ? "All_Cat" : portalState.filters.category,
      "All_Cat",
    );
    return `AwasPlus2_${opts.kind}_${newPrefix}${safeGp}_${safeCat}_${datePart}.pdf`;
  }
  return `AwasPlus2_${opts.kind}_${newPrefix}${safeGp}_${datePart}.pdf`;
}

function downloadPdfBytes(bytes: Uint8Array, fileName: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function printAwasSanctionProforma(
  singleRecord: BeneficiaryRecord | null = null,
  onlyNew = false,
  selectedOnly = false,
): Promise<void> {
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
    const ra = normKey(a.category) === "SC" || normKey(a.category) === "ST" ? 0 : 1;
    const rb = normKey(b.category) === "SC" || normKey(b.category) === "ST" ? 0 : 1;
    if (ra !== rb) return ra - rb;
    const pa = Number(a.priorityOrder);
    const pb = Number(b.priorityOrder);
    if (!Number.isNaN(pa) && !Number.isNaN(pb) && pa > 0 && pb > 0) return pa - pb;
    if (!Number.isNaN(pa) && pa > 0) return -1;
    if (!Number.isNaN(pb) && pb > 0) return 1;
    return 0;
  });

  if (pdfGenerating()) {
    showToast("⏳ पहले से एक PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setPdfGenerating(true);
    showToast(`📄 ${list.length} लाभुकों का PDF तैयार हो रहा है...`, "info");
    await yieldToUi();
    const compiler = await preloadPdfEngine();
    compiler.resetShadow();

    const gpLabel = singleRecord
      ? formatPanchayatDisplay(singleRecord.panchayat, portalState.masterPanchayats)
      : portalState.filters.panchayat === "ALL"
        ? "सभी पंचायतें"
        : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

    const targetGp = singleRecord
      ? singleRecord.panchayat
      : portalState.filters.panchayat !== "ALL"
        ? portalState.filters.panchayat
        : list[0]?.panchayat || "";
    const assignedSahayak = targetGp
      ? getSahayakForPanchayat(targetGp, portalState.sahayaks, portalState.masterPanchayats)
      : null;

    const showSigs = Boolean(portalState.enableDigitalSignatures);
    const sahSigPath =
      showSigs &&
      portalState.enableSahayakSignature !== false &&
      assignedSahayak?.enableSignature !== false
        ? mapSignatureShadow(compiler, "sig_sah", assignedSahayak?.signature)
        : null;
    const supSigPath =
      showSigs && portalState.enableSupervisorSignature !== false
        ? mapSignatureShadow(compiler, "sig_sup", portalState.supervisorSignature)
        : null;
    const bdoSigPath =
      showSigs && portalState.enableBdoSignature !== false
        ? mapSignatureShadow(compiler, "sig_bdo", portalState.bdoSignature)
        : null;

    const candSr = pickCandidateStrings(
      list.map((_, i) => String(i + 1)),
      2,
    );
    const candGp = pickCandidateStrings(
      list.map((r) => r.panchayat || ""),
      2,
    );
    const candCat = pickCandidateStrings(
      list.map((r) => r.category || ""),
      2,
    );
    const candReg = pickCandidateStrings(
      list.map((r) => r.regNo || r.id),
      2,
    );
    const candName = pickCandidateStrings(
      list.map((r) => r.name || ""),
      3,
    );
    const candFat = pickCandidateStrings(
      list.map((r) => r.father || ""),
      3,
    );
    const candJc = pickCandidateStrings(
      list.map((r) => r.jobCard || ""),
      3,
    );
    const candAad = pickCandidateStrings(
      list.map((r) => r.aadhaarNo || ""),
      2,
    );
    const candChau = pickCandidateStrings(
      list.flatMap((r) => [
        r.chauhaddiNorth || "",
        r.chauhaddiSouth || "",
        r.chauhaddiEast || "",
        r.chauhaddiWest || "",
      ]),
      4,
    );
    const candKk = pickCandidateStrings(
      list.map((r) => r.khataKhesra || ""),
      2,
    );
    const candRem = pickCandidateStrings(
      list.map((r) => r.remarks || "योग्य"),
      2,
    );

    const buildSanctionRowTypst = (r: BeneficiaryRecord, idx: number, markLastRow: boolean) => {
      const marker = markLastRow ? ` #context [#metadata(here().page()) <last-row>]` : "";
      const chauhaddiCell = `block(breakable: false, width: 100%)[
        #set text(size: 6.0pt)
        #table(
          columns: (18pt, 1fr),
          inset: (x: 2.5pt, y: 1.2pt),
          stroke: 0.45pt + luma(60),
          align: (center + horizon, left + horizon),
          [*उ०-*], [${typTextCell(r.chauhaddiNorth || "")}],
          [*द०-*], [${typTextCell(r.chauhaddiSouth || "")}],
          [*पू०-*], [${typTextCell(r.chauhaddiEast || "")}],
          [*प०-*], [${typTextCell(r.chauhaddiWest || "")}],
        )
      ]`;
      return [
        `[${typTextCell(String(idx + 1), { bold: true })}${marker}]`,
        `[${typTextCell(r.panchayat || "", { bold: true })}]`,
        `[${typTextCell(r.category || "", { bold: true })}]`,
        `[${typTextCell(r.regNo || r.id)}]`,
        `[${typTextCell(r.name || "", { bold: true })}]`,
        `[${typTextCell(r.father || "")}]`,
        `[${typTextCell(r.priorityOrder || "", { bold: true })}]`,
        `[${typTextCell(r.jobCard || "")}]`,
        `[${typTextCell(r.aadhaarNo || "")}]`,
        `table.cell(inset: 0pt)[#${chauhaddiCell}]`,
        `[${typTextCell(r.khataKhesra || "")}]`,
        `[${typTextCell(r.remarks || "योग्य")}]`,
      ].join(", ");
    };

    const sigBlockTypst = buildSignatureBlockTypst({
      gpLabel,
      sahSigPath,
      supSigPath,
      bdoSigPath,
      bottomMarginPt: PROFORMA_MARGIN_BOTTOM_PT,
    });

    const buildSanctionTypst = (splitLastRow: boolean) => {
      const canSplit = splitLastRow && list.length >= 2;
      const mainList = canSplit ? list.slice(0, -1) : list;
      const tailRec = canSplit ? list[list.length - 1] : null;
      const mainRowsTypst = mainList
        .map((r, idx) => buildSanctionRowTypst(r, idx, !canSplit && idx === mainList.length - 1))
        .join(",\n    ");
      const tailRowTypst = tailRec ? buildSanctionRowTypst(tailRec, list.length - 1, true) : "";

      return `
#set page(
  paper: "a4",
  flipped: true,
  margin: (x: ${PROFORMA_MARGIN_X_PT}pt, top: ${PROFORMA_MARGIN_TOP_PT}pt, bottom: ${PROFORMA_MARGIN_BOTTOM_PT}pt),
  footer-descent: ${PROFORMA_FOOTER_DESCENT_PT}pt,
  footer: context [
    #set text(font: "Noto Sans Devanagari", size: 7.5pt, fill: luma(90))
    #grid(
      columns: (1fr, 1fr),
      align(left)[#(${typStr("प्रखण्ड- खिजरसराय • Awas Plus 2.0")})],
      align(right)[#("पृष्ठ ") #counter(page).display("1 / 1", both: true)],
    )
  ],
)
#set text(font: "Noto Sans Devanagari", size: 7pt, fill: black)
#set table.cell(breakable: false)

#align(center)[
  #text(weight: "bold", size: 11pt)[
    #(${typStr("प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत प्रखंडो से आवास स्वीकृति हेतु प्रपत्र ।")})
  ]
]
#v(3pt)
#grid(
  columns: (1fr, 1fr),
  align(left)[#text(weight: "bold", size: 9pt)[#(${typStr("प्रखण्ड- खिजरसराय")})]],
  align(right)[#text(weight: "bold", size: 9pt)[#(${typStr(`दिनांक- ${todayFormatted()}`)})]],
)
#v(3pt)

#context {
  let maxW(items, pad) = {
    let best = 0pt
    for item in items {
      let w = measure(item).width + pad
      if w > best { best = w }
    }
    best
  }
  let clamp(v, lo, hi) = if v < lo { lo } else if v > hi { hi } else { v }
  let pad = 6.8pt

  let wSr = clamp(calc.max(22pt, maxW(${typTextArray(candSr, true)}, pad)), 22pt, 32pt)
  let wGp = clamp(calc.max(measure[*पंचायत*].width + pad, maxW(${typTextArray(candGp, true)}, pad)), 40pt, 68pt)
  let wCat = clamp(calc.max(measure[*कोटि*].width + pad, maxW(${typTextArray(candCat, true)}, pad)), 28pt, 42pt)
  let wReg = clamp(calc.max(measure[*निबंधन संख्या*].width + pad, maxW(${typTextArray(candReg)}, pad)), 54pt, 74pt)
  let wPrio = 34pt
  let wJc = clamp(calc.max(measure[*जॉब कार्ड संख्या*].width + pad, maxW(${typTextArray(candJc)}, pad)), 58pt, 108pt)
  let wAad = clamp(calc.max(measure[*आधार संख्या*].width + pad, maxW(${typTextArray(candAad)}, pad)), 52pt, 68pt)
  let wKk = clamp(calc.max(measure[*खाता खेसरा*].width + pad, maxW(${typTextArray(candKk)}, pad)), 46pt, 72pt)
  let wRem = clamp(calc.max(measure[*अभ्युक्ति*].width + pad, maxW(${typTextArray(candRem)}, pad)), 36pt, 68pt)

  let rem = ${PROFORMA_CONTENT_W_PT.toFixed(2)}pt - (wSr + wGp + wCat + wReg + wPrio + wJc + wAad + wKk + wRem)

  let nName = calc.max(measure[*लाभुक का नाम*].width + pad, maxW(${typTextArray(candName, true)}, pad))
  let nFat = calc.max(measure[*पिता/पति का नाम*].width + pad, maxW(${typTextArray(candFat)}, pad))
  let chauInnerMax = {
    let best = 0pt
    for item in ${typTextArray(candChau)} {
      let w = measure(text(size: 6.0pt)[#item]).width
      if w > best { best = w }
    }
    18pt + best + 7.5pt
  }
  let nChau = calc.max(measure[*Proposed Site की चौहदी*].width + pad, chauInnerMax)

  let minName = 68pt
  let minFat = 68pt
  let minChau = 94pt

  let wName = calc.max(minName, nName)
  let wFat = calc.max(minFat, nFat)
  let wChau = calc.max(minChau, nChau)
  let sumFlex = wName + wFat + wChau

  if sumFlex <= rem {
    let extra = rem - sumFlex
    wName = wName + extra * 0.38
    wFat = wFat + extra * 0.38
    wChau = wChau + extra * 0.24
  } else {
    let availExtra = calc.max(0pt, rem - (minName + minFat + minChau))
    let dName = calc.max(0pt, wName - minName)
    let dFat = calc.max(0pt, wFat - minFat)
    let dChau = calc.max(0pt, wChau - minChau)
    let dSum = dName + dFat + dChau
    if dSum > 0pt {
      wName = minName + availExtra * (dName / dSum)
      wFat = minFat + availExtra * (dFat / dSum)
      wChau = minChau + availExtra * (dChau / dSum)
    } else {
      wName = minName + availExtra / 3
      wFat = minFat + availExtra / 3
      wChau = minChau + availExtra / 3
    }
  }

  let colWidths = (wSr, wGp, wCat, wReg, wName, wFat, wPrio, wJc, wAad, wChau, wKk, wRem)
  let hdr = table.header(
    repeat: true,
    [*क्र० सं०*],
    [*पंचायत*],
    [*कोटि*],
    [*निबंधन संख्या*],
    [*लाभुक का नाम*],
    [*पिता/पति का नाम*],
    [*Priority No.*],
    [*जॉब कार्ड संख्या*],
    [*आधार संख्या*],
    [*Proposed Site की चौहदी*],
    [*खाता खेसरा*],
    [*अभ्युक्ति*],
  )

  table(
    columns: colWidths,
    inset: 2.2pt,
    stroke: 0.7pt + black,
    align: center + horizon,
    fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
    hdr,
    ${mainRowsTypst}
  )

  ${
    tailRowTypst
      ? `
  pagebreak()
  table(
    columns: colWidths,
    inset: 2.2pt,
    stroke: 0.7pt + black,
    align: center + horizon,
    fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
    hdr,
    ${tailRowTypst}
  )
  `
      : ""
  }
}
${sigBlockTypst}
`;
    };

    const pdfBytes = await compileProformaWithSignatureGuard(
      compiler,
      buildSanctionTypst,
      list.length,
    );
    void markSanctionExported(list);
    const fileName = buildProformaPdfFileName({
      kind: "Sanction",
      list,
      onlyNew,
      selectedOnly,
      includeCategory: true,
    });
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("Sanction PDF generation failed:", err);
    showToast("PDF बनाने में त्रुटि आई", "error");
  } finally {
    setPdfGenerating(false);
  }
}

export async function printAwasRejectionProforma(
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
          : "इस फ़िल्टर में कोई अयोग्य (Ineligible) लाभुक नहीं मिला",
      "warn",
    );
    return;
  }

  list = [...list].sort(
    (a, b) => (Number(a.priorityOrder) || 999999) - (Number(b.priorityOrder) || 999999),
  );

  if (pdfGenerating()) {
    showToast("⏳ पहले से एक PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setPdfGenerating(true);
    showToast(`📄 ${list.length} अयोग्य लाभुकों का PDF तैयार हो रहा है...`, "info");
    await yieldToUi();
    const compiler = await preloadPdfEngine();
    compiler.resetShadow();

    const gpLabel =
      portalState.filters.panchayat === "ALL"
        ? "सभी पंचायतें"
        : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

    const targetGp =
      portalState.filters.panchayat !== "ALL"
        ? portalState.filters.panchayat
        : list[0]?.panchayat || "";
    const assignedSahayak = targetGp
      ? getSahayakForPanchayat(targetGp, portalState.sahayaks, portalState.masterPanchayats)
      : null;

    const showSigs = Boolean(portalState.enableDigitalSignatures);
    const sahSigPath =
      showSigs &&
      portalState.enableSahayakSignature !== false &&
      assignedSahayak?.enableSignature !== false
        ? mapSignatureShadow(compiler, "sig_sah", assignedSahayak?.signature)
        : null;
    const supSigPath =
      showSigs && portalState.enableSupervisorSignature !== false
        ? mapSignatureShadow(compiler, "sig_sup", portalState.supervisorSignature)
        : null;
    const bdoSigPath =
      showSigs && portalState.enableBdoSignature !== false
        ? mapSignatureShadow(compiler, "sig_bdo", portalState.bdoSignature)
        : null;

    const buildRejectionRowTypst = (r: BeneficiaryRecord, idx: number, markLastRow: boolean) => {
      const marker = markLastRow ? ` #context [#metadata(here().page()) <last-row>]` : "";
      return [
        `[${typTextCell(String(idx + 1), { bold: true })}${marker}]`,
        `[${typTextCell(r.panchayat || "")}]`,
        `[${typTextCell(r.village || "")}]`,
        `[${typTextCell(r.category || "")}]`,
        `[${typTextCell(r.regNo || r.id)}]`,
        `[${typTextCell(r.name || "", { bold: true })}]`,
        `[${typTextCell(r.father || "")}]`,
        `[${typTextCell(r.priorityOrder || "")}]`,
        `align(left + horizon)[${typTextCell(r.rejectionReason || r.remarks || "अपात्र / अयोग्य")}]`,
        `[${typTextCell("अयोग्य", { bold: true })}]`,
      ].join(", ");
    };

    const sigBlockTypst = buildSignatureBlockTypst({
      gpLabel,
      sahSigPath,
      supSigPath,
      bdoSigPath,
      bottomMarginPt: PROFORMA_MARGIN_BOTTOM_PT,
    });

    const buildRejectionTypst = (splitLastRow: boolean) => {
      const canSplit = splitLastRow && list.length >= 2;
      const mainList = canSplit ? list.slice(0, -1) : list;
      const tailRec = canSplit ? list[list.length - 1] : null;
      const mainRowsTypst = mainList
        .map((r, idx) => buildRejectionRowTypst(r, idx, !canSplit && idx === mainList.length - 1))
        .join(",\n    ");
      const tailRowTypst = tailRec ? buildRejectionRowTypst(tailRec, list.length - 1, true) : "";

      return `
#set page(
  paper: "a4",
  flipped: true,
  margin: (x: ${PROFORMA_MARGIN_X_PT}pt, top: ${PROFORMA_MARGIN_TOP_PT}pt, bottom: ${PROFORMA_MARGIN_BOTTOM_PT}pt),
  footer-descent: ${PROFORMA_FOOTER_DESCENT_PT}pt,
  footer: context [
    #set text(font: "Noto Sans Devanagari", size: 7.5pt, fill: luma(90))
    #grid(
      columns: (1fr, 1fr),
      align(left)[#(${typStr(`प्रखण्ड- खिजरसराय • पंचायत- ${gpLabel}`)})],
      align(right)[#("पृष्ठ ") #counter(page).display("1 / 1", both: true)],
    )
  ],
)
#set text(font: "Noto Sans Devanagari", size: 7.3pt, fill: black)
#set table.cell(breakable: false)

#align(center)[
  #text(weight: "bold", size: 11pt)[
    #(${typStr("प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत आवास अस्वीकृति हेतु प्रपत्र ।")})
  ]
]
#v(3pt)
#grid(
  columns: (1fr, 1fr),
  align(left)[#text(weight: "bold", size: 9pt)[#(${typStr(`प्रखण्ड- खिजरसराय • पंचायत- ${gpLabel}`)})]],
  align(right)[#text(weight: "bold", size: 9pt)[#(${typStr(`दिनांक- ${todayFormatted()}`)})]],
)
#v(3pt)

#let colWidths = (26pt, 64pt, 72pt, 36pt, 74pt, 96pt, 96pt, 40pt, 1fr, 56pt)
#let hdr = table.header(
  repeat: true,
  [*क्र० सं०*],
  [*पंचायत*],
  [*ग्राम*],
  [*कोटि*],
  [*निबंधन संख्या*],
  [*लाभुक का नाम*],
  [*पिता/पति का नाम*],
  [*Priority No.*],
  [*अयोग्यता का कारण*],
  [*अभ्युक्ति*],
)

#table(
  columns: colWidths,
  inset: 2.8pt,
  stroke: 0.7pt + black,
  align: center + horizon,
  fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
  hdr,
  ${mainRowsTypst}
)
${
  tailRowTypst
    ? `
#pagebreak()
#table(
  columns: colWidths,
  inset: 2.8pt,
  stroke: 0.7pt + black,
  align: center + horizon,
  fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
  hdr,
  ${tailRowTypst}
)
`
    : ""
}
${sigBlockTypst}
`;
    };

    const pdfBytes = await compileProformaWithSignatureGuard(
      compiler,
      buildRejectionTypst,
      list.length,
    );
    void markRejectionExported(list);
    const fileName = buildProformaPdfFileName({
      kind: "Rejection",
      list,
      onlyNew,
      selectedOnly,
    });
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("Rejection PDF generation failed:", err);
    showToast("अस्वीकृति PDF बनाने में त्रुटि आई", "error");
  } finally {
    setPdfGenerating(false);
  }
}

export async function printA4Report(): Promise<void> {
  const list = filteredRecords();
  if (list.length === 0) {
    showToast("प्रिंट करने के लिए कोई रिकॉर्ड नहीं है", "warn");
    return;
  }
  if (pdfGenerating()) {
    showToast("⏳ पहले से एक PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setPdfGenerating(true);
    showToast(`📄 ${list.length} लाभुकों की A4 रिपोर्ट PDF तैयार हो रही है...`, "info");
    await yieldToUi();
    const compiler = await preloadPdfEngine();
    compiler.resetShadow();

    const rowsTypst = list
      .map((r, idx) =>
        [
          `[${typTextCell(String(idx + 1), { bold: true })}]`,
          `[${typTextCell(r.regNo || r.id)}]`,
          `[${typTextCell(r.name || "", { bold: true })}]`,
          `[${typTextCell(r.father || "")}]`,
          `[${typTextCell(r.panchayat || "")}]`,
          `[${typTextCell(r.village || "")}]`,
          `[${typTextCell(r.category || "")}]`,
          `[${typTextCell(r.jobCard || "")}]`,
          `[${typTextCell(getStatusHindi(r.status))}]`,
          `align(left + horizon)[${typTextCell(r.remarks || "")}]`,
        ].join(", "),
      )
      .join(",\n    ");

    const typSrc = `
#set page(
  paper: "a4",
  flipped: true,
  margin: (x: ${PROFORMA_MARGIN_X_PT}pt, top: 18pt, bottom: ${PROFORMA_MARGIN_BOTTOM_PT}pt),
  footer-descent: ${PROFORMA_FOOTER_DESCENT_PT}pt,
  footer: context [
    #set text(font: "Noto Sans Devanagari", size: 7.5pt, fill: luma(90))
    #grid(
      columns: (1fr, 1fr),
      align(left)[#(${typStr(`कुल लाभुक: ${list.length} • खिजरसराय`)})],
      align(right)[#("पृष्ठ ") #counter(page).display("1 / 1", both: true)],
    )
  ],
)
#set text(font: "Noto Sans Devanagari", size: 7pt, fill: black)
#set table.cell(breakable: false)

#align(center)[
  #text(weight: "bold", size: 11.5pt)[
    #(${typStr("प्रधानमंत्री आवास योजना - ग्रामीण — खिजरसराय सर्वे रिपोर्ट")})
  ]
]
#v(4pt)
#grid(
  columns: (1fr, 1fr),
  align(left)[#text(weight: "bold", size: 9pt)[#(${typStr(`कुल लाभुक: ${list.length}`)})]],
  align(right)[#text(weight: "bold", size: 9pt)[#(${typStr(`दिनांक: ${todayFormatted()}`)})]],
)
#v(4pt)

#table(
  columns: (26pt, 72pt, 100pt, 100pt, 68pt, 76pt, 36pt, 128pt, 56pt, 1fr),
  inset: 3pt,
  stroke: 0.65pt + black,
  align: center + horizon,
  fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
  table.header(
    repeat: true,
    [*क्र०*],
    [*पंजीकरण सं०*],
    [*नाम*],
    [*पिता/पति*],
    [*पंचायत*],
    [*ग्राम*],
    [*कोटि*],
    [*जॉब कार्ड*],
    [*स्थिति*],
    [*टिप्पणी*],
  ),
  ${rowsTypst}
)
`;

    const pdfBytes = await compileTypstToPdf(compiler, typSrc);
    const fileName = `Khizarsarai_PMAYG_A4_Report_${todayFormatted()}.pdf`;
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("A4 report PDF generation failed:", err);
    showToast("A4 रिपोर्ट PDF बनाने में त्रुटि आई", "error");
  } finally {
    setPdfGenerating(false);
  }
}

export async function printThreePageDrdaForm(recId: string): Promise<void> {
  const rec = portalState.records.find((r) => r.id === recId);
  if (!rec) {
    showToast("लाभुक का विवरण नहीं मिला", "warn");
    return;
  }
  if (pdfGenerating()) {
    showToast("⏳ पहले से एक PDF तैयार हो रहा है, कृपया प्रतीक्षा करें...", "info");
    return;
  }

  try {
    setPdfGenerating(true);
    showToast(`📄 ${rec.name || rec.regNo} का 3-पेज फॉर्म PDF तैयार हो रहा है...`, "info");
    await yieldToUi();
    const compiler = await preloadPdfEngine();
    compiler.resetShadow();
    const enc = new TextEncoder();
    compiler.mapShadow("/pmayg_logo.svg", enc.encode(PMAYG_LOGO_SVG));
    compiler.mapShadow("/chk.svg", enc.encode(CHECK_SVG));
    compiler.mapShadow("/arr_up.svg", enc.encode(ARROW_UP_SVG));
    compiler.mapShadow("/arr_down.svg", enc.encode(ARROW_DOWN_SVG));
    compiler.mapShadow("/arr_left.svg", enc.encode(ARROW_LEFT_SVG));
    compiler.mapShadow("/arr_right.svg", enc.encode(ARROW_RIGHT_SVG));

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
    const supSigPath =
      showSigs && portalState.enableSupervisorSignature !== false
        ? mapSignatureShadow(compiler, "sig_sup", portalState.supervisorSignature)
        : null;
    const bdoSigPath =
      showSigs && portalState.enableBdoSignature !== false
        ? mapSignatureShadow(compiler, "sig_bdo", portalState.bdoSignature)
        : null;

    const pointsTypst = [
      "1. मेरे पास पक्की छत और / या पक्की दीवारों वाला मकान नहीं है।",
      "2. मेरे पास दो या दो से अधिक कमरों का मकान नहीं है।",
      "3. मेरे पास मोटरयुक्त तिपहिया / चौपहिया वाहन नहीं है।",
      "4. मेरे पास मशीनी तिपहिया / चौपहिया कृषि उपकरण इत्यादि नहीं है।",
      "5. मेरे पास 50,000 रु० अथवा इससे अधिक ऋण सीमा वाला किसान क्रेडिट कार्ड नहीं है।",
      "6. मेरे परिवार में कोई सदस्य सरकारी कर्मचारी नहीं है।",
      "7. सरकार के पास पंजीकृत गैर-कृषि उद्यम वाला परिवार नहीं है।",
      "8. मेरे परिवार का कोई भी सदस्य 15,000 रु० से अधिक प्रति माह नहीं कमा रहा है।",
      "9. मेरे परिवार द्वारा कोई आयकर नहीं दिया जाता है।",
      "10. मेरे परिवार द्वारा कोई व्यवसाय कर नहीं दिया जाता है।",
      "11. मेरे परिवार के पास 2.5 एकड़ या इससे अधिक सिंचित भूमि नहीं है।",
      "12. मेरे परिवार के पास 5 एकड़ से अधिक असिंचित भूमि नहीं है।",
      "13. मुझे या मेरे परिवार के किसी सदस्य को पूर्व में किसी सरकारी आवास योजना का लाभ प्राप्त नहीं हुआ है।",
      "14. मुझे या मेरे परिवार में किसी सदस्य का पूर्व में कोई भी पक्का मकान उपलब्ध नहीं है।",
    ]
      .map((pt) => `#block(above: 0pt, below: 5.5pt)[#text(size: 8.4pt)[#(${typStr(pt)})]]`)
      .join("\n");

    const supImgNode = supSigPath
      ? `#image(${JSON.stringify(supSigPath)}, height: 24pt, fit: "contain")`
      : `#v(24pt)`;
    const bdoImgNode = bdoSigPath
      ? `#image(${JSON.stringify(bdoSigPath)}, height: 24pt, fit: "contain")`
      : `#v(24pt)`;

    const typSrc = `
#set page(
  paper: "a4",
  margin: 22pt,
  background: place(
    top + left,
    dx: 22pt,
    dy: 22pt,
    rect(width: 100% - 44pt, height: 100% - 44pt, stroke: 1.1pt + black),
  ),
)
#set text(font: "Noto Sans Devanagari", size: 8pt, fill: black)

// ==================== PAGE 1: REGISTRATION FORM ====================
#box(inset: 10pt, width: 100%)[
  #grid(
    columns: (112pt, 1fr, 56pt),
    gutter: 8pt,
    align: (left + horizon, center + horizon, center + horizon),
    [#image("/pmayg_logo.svg", width: 112pt)],
    [
      #text(weight: "bold", size: 8.6pt)[
        #("कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।") #linebreak()
        #("प्रधानमंत्री आवास योजना-ग्रामीण (आवास प्लस 2.0, 2024) Registration Form") #linebreak()
        #("ग्राम सभा के द्वारा पारित योग्य लाभार्थियों का आवास +2.0 योजना का निबंधन फार्म")
      ]
    ],
    [#rect(width: 56pt, height: 58pt, fill: rgb("#fafafa"), stroke: 0.8pt + black, align(center + horizon)[*Photo*])],
  )
  #v(4pt)
  #line(length: 100%, stroke: 1pt + black)
  #v(6pt)

  #rect(width: 100%, inset: 6pt, fill: rgb("#f7fafc"), stroke: 0.7pt + black)[
    #text(weight: "bold", size: 7.5pt)[
      #(${typStr(`Awaas+ ID: ${regVal}  |  पंचायत: ${gpDisp}  |  ग्राम: ${vilVal || "......."}  |  Session: 2026-27  |  Priority: ${prioVal || "--"}  |  कोटि: ${catVal || "--"}`)})
    ]
  ]
  #v(6pt)

  #table(
    columns: (1fr, 1fr),
    inset: 5pt,
    stroke: 0.7pt + black,
    align: left + horizon,
    [#(${typStr(`Beneficiary Name: ${benName}`)})], [#(${typStr(`House Hold Name: ${benName}`)})],
    [#(${typStr(`Father/Husband Name: ${fatName}`)})], [#("Gender: Male / Female")],
    [#(${typStr(`Aadhar No.: ${aadhaarVal || "........................."}`)})], [#(${typStr(`Job Card No.: ${jcVal || "........................."}`)})],
    [#(${typStr(`Mobile No: ${mobVal || "...................."}`)})], [#("Owner Types: Self / Joint | Relation: ..........")],
    [#("Person With Disability: Yes / No")], [#("If yes %PH Types: ........................")],
    table.cell(colspan: 2)[#("Whether any member suffering from: Leprosy [ ]  Cancer [ ]  HIV/AIDS [ ]  None [ ") #box(baseline: 1pt)[#image("/chk.svg", width: 7.5pt)] #(" ]")],
    [#("Whether Beneficiary wants to avail loan? Yes / No")], [#("If Yes Loan Amount: .............. (10,000 - 70,000)")],
    [#("Enrolled in Mason Training? Yes / No")], [#("Use regional house design typology? Yes / No")],
  )
  #v(6pt)

  #table(
    columns: (1fr, 1fr),
    inset: 5pt,
    stroke: 0.7pt + black,
    align: left + horizon,
    table.cell(colspan: 2, fill: rgb("#f1f5f5"), align: center)[*-:: House Site Details ::-*],
    [#(${typStr(`Plot No. / खाता-खेसरा: ${khataVal || "........................"}`)})], [#("Site Allotted By Govt: YES / NO")],
    table.cell(colspan: 2)[#("If No, Whether Site Is Encroachment Land Of: Charagah / Pond / Common Land / No Encroachment")],
    [#(${typStr(`Land Survey No.: ${khesraPart || khataVal || "........................"}`)})], [#("Extent Of House Site (sq. yards): ..............")],
  )
  #v(6pt)

  #table(
    columns: (1fr, 1fr),
    inset: 5pt,
    stroke: 0.7pt + black,
    align: left + horizon,
    table.cell(colspan: 2, fill: rgb("#f1f5f5"), align: center)[*-:: Bank Account Details ::-*],
    [#("Bank Name: ........................................")], [#("Branch Name: ........................................")],
    [#("IFSC Code: ........................................")], [#("A/C No: .............................................")],
    table.cell(colspan: 2)[#(${typStr(`Account Holder Name (As per Bank Account): ${benName}`)})],
  )
  #v(24pt)

  #grid(
    columns: (1fr, 1fr, 1fr, 1fr),
    gutter: 8pt,
    align(center)[
      #v(24pt)
      #line(length: 85%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 6.8pt)[#("लाभुक का हस्ताक्षर /") #linebreak() #("अंगूठे का निशान")]
    ],
    align(center)[
      #v(24pt)
      #line(length: 85%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 6.8pt)[#("ग्रामीण आवास सहायक") #linebreak() #(${typStr(`${assignedSahayak?.name ? `(${assignedSahayak.name}) ` : ""}${gpDisp}`)})]
    ],
    align(center)[
      ${supImgNode}
      #line(length: 85%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 6.8pt)[#("ग्रामीण आवास पर्यवेक्षक") #linebreak() #("खिजरसराय")]
    ],
    align(center)[
      ${bdoImgNode}
      #line(length: 85%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 6.8pt)[#("प्रति-हस्ताक्षर") #linebreak() #("प्रखण्ड विकास पदाधिकारी, खिजरसराय")]
    ],
  )
]

#pagebreak()

// ==================== PAGE 2: NAJARI NAKSHA & CHAUHADDI ====================
#box(inset: 10pt, width: 100%)[
  #grid(
    columns: (112pt, 1fr),
    gutter: 8pt,
    align: (left + horizon, center + horizon),
    [#image("/pmayg_logo.svg", width: 112pt)],
    [
      #text(weight: "bold", size: 10pt)[
        #("प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 अन्तर्गत") #linebreak()
        #("प्रस्तावित आवास स्थल का नजरी नक्शा एवं चौहद्दी प्रमाण-पत्र")
      ]
    ],
  )
  #v(4pt)
  #line(length: 100%, stroke: 1pt + black)
  #v(8pt)

  #text(weight: "bold", size: 9.5pt)[#("1. लाभार्थी एवं स्थल का सामान्य विवरण")]
  #v(4pt)
  #table(
    columns: (1fr, 1fr),
    inset: 5pt,
    stroke: 0.7pt + black,
    align: left + horizon,
    [#(${typStr(`लाभार्थी का नाम: ${benName}`)})], [#(${typStr(`पिता/पति का नाम: ${fatName}`)})],
    [#(${typStr(`PMAY(G) ID: ${regVal}`)})], [#(${typStr(`वित्तीय वर्ष: 2026-27  |  Priority No.: ${prioVal || "-"}`)})],
    [#(${typStr(`ग्राम/टोला: ${vilVal || "................"}`)})], [#(${typStr(`ग्राम पंचायत: ${gpDisp}`)})],
    [#("प्रखंड: खिजरसराय")], [#("जिला: गया")],
    [#(${typStr(`खाता सं. / खसरा सं.: ${khataVal || "................"}`)})], [#("प्रस्तावित क्षेत्रफल: 25 वर्गमीटर / 269 वर्गफीट")],
  )
  #v(10pt)

  #text(weight: "bold", size: 9.5pt)[#("2. प्रस्तावित आवास स्थल का नजरी नक्शा (हस्तनिर्मित रेखाचित्र)")]
  #v(4pt)
  #rect(width: 100%, height: 215pt, stroke: 0.9pt + black, inset: 8pt)[
    #grid(
      columns: (1fr, 1fr, 1fr),
      rows: (auto, 1fr, auto),
      [], align(center + top)[#text(weight: "bold", size: 9.5pt)[#("उत्तर ") #box(baseline: 1pt)[#image("/arr_up.svg", width: 8.5pt)]]], [],
      align(left + horizon)[#text(weight: "bold", size: 9.5pt)[#("पश्चिम ") #box(baseline: 1pt)[#image("/arr_left.svg", width: 8.5pt)]]],
      align(center + horizon)[#text(size: 8.5pt)[#("(यहाँ नजरी नक्शा बनाएं)")]],
      align(right + horizon)[#text(weight: "bold", size: 9.5pt)[#box(baseline: 1pt)[#image("/arr_right.svg", width: 8.5pt)] #(" पूर्व")]],
      [], align(center + bottom)[#text(weight: "bold", size: 9.5pt)[#box(baseline: 1pt)[#image("/arr_down.svg", width: 8.5pt)] #(" दक्षिण")]], [],
    )
  ]
  #v(10pt)

  #text(weight: "bold", size: 9.5pt)[#("3. प्रस्तावित भूमि की चौहद्दी (सीमा विवरण)")]
  #v(4pt)
  #table(
    columns: (1fr, 1fr, 1fr, 1fr),
    inset: 5pt,
    stroke: 0.7pt + black,
    align: center + horizon,
    fill: (_, y) => if y == 0 { rgb("#f1f5f5") } else { none },
    [*उत्तर (North)*], [*दक्षिण (South)*], [*पूर्व (East)*], [*पश्चिम (West)*],
    [*${typTextCell(northVal || "-")}*], [*${typTextCell(southVal || "-")}*], [*${typTextCell(eastVal || "-")}*], [*${typTextCell(westVal || "-")}*],
  )
  #v(10pt)

  #text(weight: "bold", size: 9.5pt)[#("4. घोषणा एवं भौतिक सत्यापन")]
  #v(4pt)
  #text(size: 8.3pt)[
    #(${typStr("प्रमाणित किया जाता है कि उपरोक्त दर्शायी गई भूमि लाभार्थी के वैध स्वामित्व एवं दखल-कब्जे में है तथा किसी भी प्रकार के भूमि विवाद से मुक्त है। नजरी नक्शा एवं चौहद्दी का मिलान स्थल पर भौतिक रूप से सही पाया गया है।")})
  ]
  #v(28pt)

  #grid(
    columns: (1fr, 1fr),
    gutter: 30pt,
    align(center)[
      #line(length: 80%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 8pt)[#("लाभार्थी के हस्ताक्षर / अंगूठे का निशान")]
    ],
    align(center)[
      #line(length: 80%, stroke: 0.7pt + black)
      #v(2pt)
      #text(weight: "bold", size: 8pt)[#("ग्रामीण आवास सहायक") #linebreak() #(${typStr(assignedSahayak?.name ? `(${assignedSahayak.name})` : "(हस्ताक्षर एवं मुहर)")})]
    ],
  )
]

#pagebreak()

// ==================== PAGE 3: AFFIDAVIT (SHAPATH-PATRA) ====================
#box(inset: 10pt, width: 100%)[
  #grid(
    columns: (112pt, 1fr, 56pt),
    gutter: 8pt,
    align: (left + horizon, center + horizon, center + horizon),
    [#image("/pmayg_logo.svg", width: 112pt)],
    [
      #text(weight: "bold", size: 9.5pt)[
        #("प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 सूची अन्तर्गत") #linebreak()
        #("लाभ प्राप्त करने वाले लाभार्थी का शपथ-पत्र ।") #linebreak()
        #("शपथ-पत्र")
      ]
    ],
    [#rect(width: 56pt, height: 58pt, fill: rgb("#fafafa"), stroke: 0.8pt + black, align(center + horizon)[*PHOTO*])],
  )
  #v(4pt)
  #line(length: 100%, stroke: 1pt + black)
  #v(8pt)

  #text(size: 8.8pt)[
    #(${typStr(`मैं ${benName || "...................."}, पिता/पति- ${fatName || "...................."}, PMAY(G) ID- ${regVal}, कोटि- ${catVal || "......"}, ग्राम/टोला- ${vilVal || "................"}, ग्राम पंचायत- ${gpDisp}, प्रखण्ड- खिजरसराय, जिला- गया का स्थायी निवासी हूँ। मैं यह सच-सच हलफन बयान करता / करती हूँ-`)})
  ]
  #v(8pt)

  ${pointsTypst}

  #v(6pt)
  #rect(width: 100%, inset: 6pt, fill: rgb("#fafafa"), stroke: 0.7pt + black)[
    #text(weight: "bold", size: 8.2pt)[
      #(${typStr(`खाता संख्या: ${khataPart || "............"}   |   खेसरा संख्या: ${khesraPart || "............"}`)}) #linebreak()
      #(${typStr(`चौहद्दी :- उत्तर: ${northVal || "........"} | दक्षिण: ${southVal || "........"} | पूरब: ${eastVal || "........"} | पश्चिम: ${westVal || "........"}`)})
    ]
  ]
  #v(8pt)

  #text(weight: "bold", size: 8.3pt)[
    #(${typStr("मैं घोषणा करता / करती हूँ कि कंडिका 01 से 14 तक उपरोक्त बिन्दु सत्य हैं। यदि भविष्य में गलत पाया जाता है तो मैं उचित कानूनी कार्रवाई के लिए उत्तरदायी होऊँगा।")})
  ]
  #v(26pt)

  #align(right)[
    #box(width: 210pt)[
      #align(center)[
        #line(length: 100%, stroke: 0.8pt + black)
        #v(3pt)
        #text(weight: "bold", size: 8.5pt)[#("लाभार्थी का हस्ताक्षर / अंगूठा का निशान")]
      ]
    ]
  ]
]
`;

    const pdfBytes = await compileTypstToPdf(compiler, typSrc);
    const safeId = String(regVal || rec.id).replace(/[^A-Za-z0-9_-]/g, "_");
    const fileName = `DRDA_3Page_Form_${safeId}_${todayFormatted()}.pdf`;
    downloadPdfBytes(pdfBytes, fileName);
    showToast(`✅ ${fileName} डाउनलोड हो गया!`);
  } catch (err) {
    console.error("3-Page DRDA PDF generation failed:", err);
    showToast("3-पेज फॉर्म PDF बनाने में त्रुटि आई", "error");
  } finally {
    setPdfGenerating(false);
  }
}

import "regenerator-runtime/runtime.js";
import { createSignal } from "solid-js";
import regularFontUrl from "@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf?url";
import boldFontUrl from "@expo-google-fonts/noto-sans-devanagari/700Bold/NotoSansDevanagari_700Bold.ttf?url";
import type { PDFDocument, PDFFont, PDFImage, PDFPage } from "pdf-lib";
import {
  filteredRecords,
  markRejectionExported,
  markSanctionExported,
  portalState,
} from "@shared/db";
import {
  formatPanchayatDisplay,
  getSahayakForPanchayat,
  getStatusHindi,
  normKey,
  showToast,
  todayFormatted,
  type BeneficiaryRecord,
} from "@shared/lib";

const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
const A4_PORTRAIT: [number, number] = [595.28, 841.89];

export const [pdfGenerating, setPdfGenerating] = createSignal(false);

interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
}

interface PdfEngineDeps {
  PDFDocument: typeof import("pdf-lib").PDFDocument;
  rgb: typeof import("pdf-lib").rgb;
  fontkit: Parameters<PDFDocument["registerFontkit"]>[0];
  regBytes: ArrayBuffer;
  boldBytes: ArrayBuffer;
}

let cachedRegularBytes: ArrayBuffer | null = null;
let cachedBoldBytes: ArrayBuffer | null = null;
let warmEnginePromise: Promise<PdfEngineDeps> | null = null;
const fontCharCache = new WeakMap<PDFFont, Map<string, boolean>>();

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => window.setTimeout(resolve, 0));
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

async function fetchFontBytes(url: string, cache: "regular" | "bold"): Promise<ArrayBuffer> {
  if (cache === "regular" && cachedRegularBytes) return cachedRegularBytes;
  if (cache === "bold" && cachedBoldBytes) return cachedBoldBytes;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${res.status}`);
  const buf = await res.arrayBuffer();
  if (cache === "regular") cachedRegularBytes = buf;
  else cachedBoldBytes = buf;
  return buf;
}

export function preloadPdfEngine(): Promise<PdfEngineDeps> {
  if (!warmEnginePromise) {
    warmEnginePromise = (async () => {
      const [{ PDFDocument, rgb }, fontkitMod, regBytes, boldBytes] = await Promise.all([
        import("pdf-lib"),
        import("@pdf-lib/fontkit"),
        fetchFontBytes(regularFontUrl, "regular"),
        fetchFontBytes(boldFontUrl, "bold"),
      ]);
      const fontkit = ((fontkitMod as unknown as { default?: unknown }).default ??
        fontkitMod) as Parameters<PDFDocument["registerFontkit"]>[0];
      return { PDFDocument, rgb, fontkit, regBytes, boldBytes };
    })().catch((err) => {
      warmEnginePromise = null;
      throw err;
    });
  }
  return warmEnginePromise;
}

async function createPdfWithFonts(): Promise<{
  doc: PDFDocument;
  fonts: PdfFonts;
  rgb: typeof import("pdf-lib").rgb;
}> {
  const { PDFDocument, rgb, fontkit, regBytes, boldBytes } = await preloadPdfEngine();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  const [regular, bold] = await Promise.all([
    doc.embedFont(regBytes, { subset: false }),
    doc.embedFont(boldBytes, { subset: false }),
  ]);

  return { doc, fonts: { regular, bold }, rgb };
}

/** Strips characters that the embedded font cannot encode (cached O(1) per glyph). */
function safeText(font: PDFFont, raw: unknown): string {
  const s = String(raw ?? "").replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  let map = fontCharCache.get(font);
  if (!map) {
    map = new Map<string, boolean>();
    fontCharCache.set(font, map);
  }
  let out = "";
  for (const ch of s) {
    let ok = map.get(ch);
    if (ok === undefined) {
      try {
        font.encodeText(ch);
        ok = true;
      } catch {
        ok = false;
      }
      map.set(ch, ok);
    }
    if (ok) out += ch;
  }
  return out;
}

function wrapLines(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const clean = safeText(font, text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  const pushBrokenWord = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      const candidate = chunk + ch;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !chunk) {
        chunk = candidate;
      } else {
        lines.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) current = chunk;
  };

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(w, size) <= maxWidth) {
        current = w;
      } else {
        pushBrokenWord(w);
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function drawTextAligned(
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    font: PDFFont;
    size: number;
    align?: "left" | "center" | "right";
    color?: ReturnType<typeof import("pdf-lib").rgb>;
    paddingX?: number;
    maxLines?: number;
  },
): void {
  const padX = opts.paddingX ?? 3;
  const usableW = Math.max(8, opts.width - padX * 2);
  let lines = wrapLines(opts.font, text, opts.size, usableW);
  if (opts.maxLines && lines.length > opts.maxLines) {
    lines = lines.slice(0, opts.maxLines);
  }
  const lineHeight = opts.size * 1.25;
  const totalTextH = lines.length * lineHeight;
  let startY = opts.y + (opts.height + totalTextH) / 2 - opts.size * 0.92;
  if (startY > opts.y + opts.height - opts.size) {
    startY = opts.y + opts.height - opts.size - 1;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const w = opts.font.widthOfTextAtSize(line, opts.size);
    let drawX = opts.x + padX;
    if (opts.align === "center") {
      drawX = opts.x + Math.max(padX, (opts.width - w) / 2);
    } else if (opts.align === "right") {
      drawX = opts.x + opts.width - padX - w;
    }
    page.drawText(line, {
      x: drawX,
      y: startY - i * lineHeight,
      size: opts.size,
      font: opts.font,
      color: opts.color,
    });
  }
}

function drawBoxedCell(
  page: PDFPage,
  rgb: typeof import("pdf-lib").rgb,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    font: PDFFont;
    size: number;
    align?: "left" | "center" | "right";
    bg?: [number, number, number];
    borderWidth?: number;
    paddingX?: number;
    maxLines?: number;
  },
): void {
  page.drawRectangle({
    x: opts.x,
    y: opts.y,
    width: opts.width,
    height: opts.height,
    color: opts.bg ? rgb(opts.bg[0], opts.bg[1], opts.bg[2]) : undefined,
    borderColor: rgb(0, 0, 0),
    borderWidth: opts.borderWidth ?? 0.8,
  });
  if (opts.text) {
    drawTextAligned(page, opts.text, {
      x: opts.x,
      y: opts.y,
      width: opts.width,
      height: opts.height,
      font: opts.font,
      size: opts.size,
      align: opts.align ?? "center",
      color: rgb(0, 0, 0),
      paddingX: opts.paddingX,
      maxLines: opts.maxLines,
    });
  }
}

async function embedSignatureDataUrl(
  doc: PDFDocument,
  dataUrl: string | undefined,
): Promise<PDFImage | null> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  try {
    const base64 = dataUrl.split(",")[1];
    if (!base64) return null;
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    if (dataUrl.includes("image/png")) return await doc.embedPng(bytes);
    return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
}

function drawSignatureImage(
  page: PDFPage,
  img: PDFImage | null,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  align: "left" | "center" | "right",
): void {
  if (!img) return;
  const dims = img.scale(1);
  const ratio = Math.min(maxW / dims.width, maxH / dims.height, 1);
  const w = dims.width * ratio;
  const h = dims.height * ratio;
  let drawX = x;
  if (align === "center") drawX = x + (maxW - w) / 2;
  else if (align === "right") drawX = x + maxW - w;
  page.drawImage(img, { x: drawX, y, width: w, height: h });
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

function drawPmaygLogoVector(
  page: PDFPage,
  fonts: PdfFonts,
  rgb: typeof import("pdf-lib").rgb,
  x: number,
  y: number,
): void {
  page.drawRectangle({
    x,
    y,
    width: 112,
    height: 36,
    color: rgb(1, 0.984, 0.92),
    borderColor: rgb(0.84, 0.83, 0.82),
    borderWidth: 0.8,
  });
  page.drawRectangle({
    x: x + 6,
    y: y + 7,
    width: 18,
    height: 15,
    color: rgb(0.996, 0.953, 0.78),
    borderColor: rgb(0.57, 0.25, 0.05),
    borderWidth: 1,
  });
  page.drawRectangle({ x: x + 12, y: y + 7, width: 6, height: 10, color: rgb(0.08, 0.5, 0.24) });
  page.drawLine({
    start: { x: x + 4, y: y + 22 },
    end: { x: x + 15, y: y + 31 },
    thickness: 2,
    color: rgb(0.72, 0.11, 0.11),
  });
  page.drawLine({
    start: { x: x + 15, y: y + 31 },
    end: { x: x + 26, y: y + 22 },
    thickness: 2,
    color: rgb(0.72, 0.11, 0.11),
  });
  page.drawText(safeText(fonts.bold, "प्रधान मंत्री"), {
    x: x + 31,
    y: y + 24,
    size: 7.5,
    font: fonts.bold,
    color: rgb(0.72, 0.11, 0.11),
  });
  page.drawText(safeText(fonts.bold, "आवास योजना-ग्रामीण"), {
    x: x + 31,
    y: y + 15,
    size: 6.8,
    font: fonts.bold,
    color: rgb(0.08, 0.5, 0.24),
  });
  page.drawText("PMAY - Gramin", {
    x: x + 31,
    y: y + 6,
    size: 6.5,
    font: fonts.bold,
    color: rgb(0.12, 0.23, 0.54),
  });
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
    const { doc, fonts, rgb } = await createPdfWithFonts();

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
    const sahSigImg =
      showSigs && assignedSahayak?.enableSignature !== false
        ? await embedSignatureDataUrl(doc, assignedSahayak?.signature)
        : null;
    const supSigImg =
      showSigs && portalState.enableSupervisorSignature !== false
        ? await embedSignatureDataUrl(doc, portalState.supervisorSignature)
        : null;
    const bdoSigImg =
      showSigs && portalState.enableBdoSignature !== false
        ? await embedSignatureDataUrl(doc, portalState.bdoSignature)
        : null;

    const ROWS_PER_PAGE = 10;
    const totalPages = Math.ceil(list.length / ROWS_PER_PAGE);
    const marginX = 20;
    const colWidths = [24, 52, 34, 62, 74, 74, 34, 102, 64, 168, 56, 58]; // sum = 802pt
    const headers = [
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
      "खाता खेसरा",
      "अभ्युक्ति",
    ];

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      if (pageIdx > 0 && pageIdx % 4 === 0) await yieldToUi();
      const page = doc.addPage(A4_LANDSCAPE);
      const [pageW, pageH] = A4_LANDSCAPE;
      const chunk = list.slice(pageIdx * ROWS_PER_PAGE, (pageIdx + 1) * ROWS_PER_PAGE);

      const title =
        "प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत प्रखंडो से आवास स्वीकृति हेतु प्रपत्र ।";
      drawTextAligned(page, title, {
        x: marginX,
        y: pageH - 38,
        width: pageW - marginX * 2,
        height: 20,
        font: fonts.bold,
        size: 11.5,
        align: "center",
        color: rgb(0, 0, 0),
      });

      const rightMeta =
        totalPages > 1
          ? `दिनांक- ${todayFormatted()}   पृष्ठ- ${pageIdx + 1} / ${totalPages}`
          : `दिनांक- ${todayFormatted()}`;
      page.drawText(safeText(fonts.bold, "प्रखण्ड- खिजरसराय"), {
        x: marginX + 2,
        y: pageH - 52,
        size: 9.5,
        font: fonts.bold,
        color: rgb(0, 0, 0),
      });
      const rW = fonts.bold.widthOfTextAtSize(safeText(fonts.bold, rightMeta), 9.5);
      page.drawText(safeText(fonts.bold, rightMeta), {
        x: pageW - marginX - rW - 2,
        y: pageH - 52,
        size: 9.5,
        font: fonts.bold,
        color: rgb(0, 0, 0),
      });

      const headerH = 26;
      let cursorY = pageH - 58 - headerH;
      let cursorX = marginX;
      headers.forEach((h, cIdx) => {
        drawBoxedCell(page, rgb, {
          x: cursorX,
          y: cursorY,
          width: colWidths[cIdx],
          height: headerH,
          text: h,
          font: fonts.bold,
          size: 7.8,
          bg: [0.95, 0.96, 0.96],
          borderWidth: 0.9,
        });
        cursorX += colWidths[cIdx];
      });

      const rowH = 42;
      chunk.forEach((r, subIdx) => {
        const globalIdx = pageIdx * ROWS_PER_PAGE + subIdx;
        cursorY -= rowH;
        const rowVals = [
          String(globalIdx + 1),
          r.panchayat || "",
          r.category || "",
          r.regNo || r.id,
          r.name || "",
          r.father || "",
          r.priorityOrder || "",
          r.jobCard || "",
          r.aadhaarNo || "",
          "",
          r.khataKhesra || "",
          r.remarks || "योग्य",
        ];

        let rx = marginX;
        rowVals.forEach((val, cIdx) => {
          if (cIdx === 9) {
            const subH = rowH / 4;
            const lblW = 20;
            const dirs: Array<[string, string]> = [
              ["उ०-", r.chauhaddiNorth || ""],
              ["द०-", r.chauhaddiSouth || ""],
              ["पू०-", r.chauhaddiEast || ""],
              ["प०-", r.chauhaddiWest || ""],
            ];
            dirs.forEach(([lbl, txt], dIdx) => {
              const sy = cursorY + rowH - (dIdx + 1) * subH;
              drawBoxedCell(page, rgb, {
                x: rx,
                y: sy,
                width: lblW,
                height: subH,
                text: lbl,
                font: fonts.bold,
                size: 6.5,
                borderWidth: 0.6,
                paddingX: 1,
              });
              drawBoxedCell(page, rgb, {
                x: rx + lblW,
                y: sy,
                width: colWidths[9] - lblW,
                height: subH,
                text: txt,
                font: fonts.regular,
                size: 6.5,
                align: "left",
                borderWidth: 0.6,
                paddingX: 3,
                maxLines: 1,
              });
            });
          } else {
            const isBoldCol = cIdx === 0 || cIdx === 1 || cIdx === 2 || cIdx === 4 || cIdx === 6;
            drawBoxedCell(page, rgb, {
              x: rx,
              y: cursorY,
              width: colWidths[cIdx],
              height: rowH,
              text: val,
              font: isBoldCol ? fonts.bold : fonts.regular,
              size: cIdx === 7 || cIdx === 8 ? 6.8 : 7.2,
              borderWidth: 0.75,
              maxLines: 3,
            });
          }
          rx += colWidths[cIdx];
        });
      });

      const sigBaseY = 22;
      drawSignatureImage(page, sahSigImg, marginX, sigBaseY + 24, 110, 26, "left");
      drawSignatureImage(page, supSigImg, pageW / 2 - 55, sigBaseY + 24, 110, 26, "center");
      drawSignatureImage(page, bdoSigImg, pageW - marginX - 110, sigBaseY + 24, 110, 26, "right");

      drawTextAligned(page, `ग्रामीण आवास सहायक\nपंचायत- ${gpLabel}`, {
        x: marginX,
        y: sigBaseY,
        width: 220,
        height: 22,
        font: fonts.bold,
        size: 8.5,
        align: "left",
      });
      drawTextAligned(page, "ग्रामीण आवास पर्यवेक्षक\nखिजरसराय", {
        x: pageW / 2 - 110,
        y: sigBaseY,
        width: 220,
        height: 22,
        font: fonts.bold,
        size: 8.5,
        align: "center",
      });
      drawTextAligned(page, "प्रखंड विकास पदाधिकारी\nखिजरसराय", {
        x: pageW - marginX - 220,
        y: sigBaseY,
        width: 220,
        height: 22,
        font: fonts.bold,
        size: 8.5,
        align: "right",
      });
    }

    const pdfBytes = await doc.save();
    void markSanctionExported(list);
    const safeGp = String(
      portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
    ).replace(/[^A-Za-z0-9_-]/g, "_");
    const safeCat = String(
      portalState.filters.category === "ALL" ? "All_Cat" : portalState.filters.category,
    ).replace(/[^A-Za-z0-9_-]/g, "_");
    const fileName = `AwasPlus2_Sanction_${onlyNew ? "New_" : ""}${safeGp}_${safeCat}_${todayFormatted()}.pdf`;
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
    const { doc, fonts, rgb } = await createPdfWithFonts();

    const gpLabel =
      portalState.filters.panchayat === "ALL"
        ? "सभी पंचायतें"
        : formatPanchayatDisplay(portalState.filters.panchayat, portalState.masterPanchayats);

    const ROWS_PER_PAGE = 14;
    const totalPages = Math.ceil(list.length / ROWS_PER_PAGE);
    const marginX = 20;
    const colWidths = [26, 66, 74, 38, 76, 98, 98, 42, 224, 60]; // sum = 802pt
    const headers = [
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
    ];

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      if (pageIdx > 0 && pageIdx % 4 === 0) await yieldToUi();
      const page = doc.addPage(A4_LANDSCAPE);
      const [pageW, pageH] = A4_LANDSCAPE;
      const chunk = list.slice(pageIdx * ROWS_PER_PAGE, (pageIdx + 1) * ROWS_PER_PAGE);

      drawTextAligned(
        page,
        "प्रधानमंत्री आवास योजना-ग्रामीण (Awas Plus 2.0) 2026-27 अंतर्गत आवास अस्वीकृति हेतु प्रपत्र ।",
        {
          x: marginX,
          y: pageH - 38,
          width: pageW - marginX * 2,
          height: 20,
          font: fonts.bold,
          size: 11.5,
          align: "center",
          color: rgb(0, 0, 0),
        },
      );

      page.drawText(safeText(fonts.bold, `प्रखण्ड- खिजरसराय • पंचायत- ${gpLabel}`), {
        x: marginX + 2,
        y: pageH - 52,
        size: 9.5,
        font: fonts.bold,
      });
      const rightMeta =
        totalPages > 1
          ? `दिनांक- ${todayFormatted()}   पृष्ठ ${pageIdx + 1}/${totalPages}`
          : `दिनांक- ${todayFormatted()}`;
      const rW = fonts.bold.widthOfTextAtSize(safeText(fonts.bold, rightMeta), 9.5);
      page.drawText(safeText(fonts.bold, rightMeta), {
        x: pageW - marginX - rW - 2,
        y: pageH - 52,
        size: 9.5,
        font: fonts.bold,
      });

      const headerH = 24;
      let cursorY = pageH - 58 - headerH;
      let cx = marginX;
      headers.forEach((h, cIdx) => {
        drawBoxedCell(page, rgb, {
          x: cx,
          y: cursorY,
          width: colWidths[cIdx],
          height: headerH,
          text: h,
          font: fonts.bold,
          size: 8,
          bg: [0.95, 0.96, 0.96],
          borderWidth: 0.9,
        });
        cx += colWidths[cIdx];
      });

      const rowH = 31;
      chunk.forEach((r, subIdx) => {
        cursorY -= rowH;
        const vals = [
          String(pageIdx * ROWS_PER_PAGE + subIdx + 1),
          r.panchayat || "",
          r.village || "",
          r.category || "",
          r.regNo || r.id,
          r.name || "",
          r.father || "",
          r.priorityOrder || "",
          r.rejectionReason || r.remarks || "अपात्र / अयोग्य",
          "अयोग्य",
        ];
        let rx = marginX;
        vals.forEach((val, cIdx) => {
          drawBoxedCell(page, rgb, {
            x: rx,
            y: cursorY,
            width: colWidths[cIdx],
            height: rowH,
            text: val,
            font: cIdx === 5 || cIdx === 9 ? fonts.bold : fonts.regular,
            size: 7.5,
            align: cIdx === 8 ? "left" : "center",
            borderWidth: 0.75,
            maxLines: 2,
          });
          rx += colWidths[cIdx];
        });
      });

      page.drawText(safeText(fonts.bold, `ग्रामीण आवास सहायक (पंचायत- ${gpLabel})`), {
        x: marginX,
        y: 24,
        size: 8.5,
        font: fonts.bold,
      });
      const supTxt = "ग्रामीण आवास पर्यवेक्षक, खिजरसराय";
      page.drawText(safeText(fonts.bold, supTxt), {
        x: pageW / 2 - fonts.bold.widthOfTextAtSize(safeText(fonts.bold, supTxt), 8.5) / 2,
        y: 24,
        size: 8.5,
        font: fonts.bold,
      });
      const bdoTxt = "प्रखंड विकास पदाधिकारी, खिजरसराय";
      page.drawText(safeText(fonts.bold, bdoTxt), {
        x: pageW - marginX - fonts.bold.widthOfTextAtSize(safeText(fonts.bold, bdoTxt), 8.5),
        y: 24,
        size: 8.5,
        font: fonts.bold,
      });
    }

    const pdfBytes = await doc.save();
    void markRejectionExported(list);
    const safeGp = String(
      portalState.filters.panchayat === "ALL" ? "All_GP" : portalState.filters.panchayat,
    ).replace(/[^A-Za-z0-9_-]/g, "_");
    const fileName = `AwasPlus2_Rejection_${onlyNew ? "New_" : ""}${safeGp}_${todayFormatted()}.pdf`;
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
    const { doc, fonts, rgb } = await createPdfWithFonts();

    const ROWS_PER_PAGE = 18;
    const totalPages = Math.ceil(list.length / ROWS_PER_PAGE);
    const marginX = 20;
    const colWidths = [26, 72, 100, 100, 68, 76, 36, 128, 56, 140]; // sum = 802pt
    const headers = [
      "क्र०",
      "पंजीकरण सं०",
      "नाम",
      "पिता/पति",
      "पंचायत",
      "ग्राम",
      "कोटि",
      "जॉब कार्ड",
      "स्थिति",
      "टिप्पणी",
    ];

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      if (pageIdx > 0 && pageIdx % 4 === 0) await yieldToUi();
      const page = doc.addPage(A4_LANDSCAPE);
      const [pageW, pageH] = A4_LANDSCAPE;
      const chunk = list.slice(pageIdx * ROWS_PER_PAGE, (pageIdx + 1) * ROWS_PER_PAGE);

      drawTextAligned(page, "प्रधानमंत्री आवास योजना - ग्रामीण — खिजरसराय सर्वे रिपोर्ट", {
        x: marginX,
        y: pageH - 36,
        width: pageW - marginX * 2,
        height: 18,
        font: fonts.bold,
        size: 11.5,
        align: "center",
      });

      page.drawText(
        safeText(fonts.bold, `कुल लाभुक: ${list.length} • पृष्ठ ${pageIdx + 1}/${totalPages}`),
        { x: marginX + 2, y: pageH - 50, size: 9, font: fonts.bold },
      );
      const dtTxt = `दिनांक: ${todayFormatted()}`;
      page.drawText(safeText(fonts.bold, dtTxt), {
        x: pageW - marginX - fonts.bold.widthOfTextAtSize(safeText(fonts.bold, dtTxt), 9),
        y: pageH - 50,
        size: 9,
        font: fonts.bold,
      });

      const headerH = 22;
      let cursorY = pageH - 56 - headerH;
      let cx = marginX;
      headers.forEach((h, cIdx) => {
        drawBoxedCell(page, rgb, {
          x: cx,
          y: cursorY,
          width: colWidths[cIdx],
          height: headerH,
          text: h,
          font: fonts.bold,
          size: 7.5,
          bg: [0.95, 0.96, 0.96],
          borderWidth: 0.85,
        });
        cx += colWidths[cIdx];
      });

      const rowH = 26;
      chunk.forEach((r, subIdx) => {
        cursorY -= rowH;
        const vals = [
          String(pageIdx * ROWS_PER_PAGE + subIdx + 1),
          r.regNo || r.id,
          r.name || "",
          r.father || "",
          r.panchayat || "",
          r.village || "",
          r.category || "",
          r.jobCard || "",
          getStatusHindi(r.status),
          r.remarks || "",
        ];
        let rx = marginX;
        vals.forEach((val, cIdx) => {
          drawBoxedCell(page, rgb, {
            x: rx,
            y: cursorY,
            width: colWidths[cIdx],
            height: rowH,
            text: val,
            font: cIdx === 2 ? fonts.bold : fonts.regular,
            size: 7,
            align: cIdx === 9 ? "left" : "center",
            borderWidth: 0.65,
            maxLines: 2,
          });
          rx += colWidths[cIdx];
        });
      });
    }

    const pdfBytes = await doc.save();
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
    const { doc, fonts, rgb } = await createPdfWithFonts();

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
    const supSigImg =
      showSigs && portalState.enableSupervisorSignature !== false
        ? await embedSignatureDataUrl(doc, portalState.supervisorSignature)
        : null;
    const bdoSigImg =
      showSigs && portalState.enableBdoSignature !== false
        ? await embedSignatureDataUrl(doc, portalState.bdoSignature)
        : null;

    const [pW, pH] = A4_PORTRAIT;
    const m = 24;
    const boxW = pW - m * 2;

    // ==================== PAGE 1: REGISTRATION FORM ====================
    const p1 = doc.addPage(A4_PORTRAIT);
    p1.drawRectangle({
      x: m,
      y: m,
      width: boxW,
      height: pH - m * 2,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1.2,
    });

    const p1Pad = m + 10;
    const innerW = boxW - 20;
    drawPmaygLogoVector(p1, fonts, rgb, p1Pad, pH - m - 48);
    drawTextAligned(
      p1,
      "कार्यालय, प्रखण्ड विकास पदाधिकारी, खिजरसराय, गया।\nप्रधानमंत्री आवास योजना-ग्रामीण (आवास प्लस 2.0, 2024) Registration Form\nग्राम सभा के द्वारा पारित योग्य लाभार्थियों का आवास +2.0 योजना का निबंधन फार्म",
      {
        x: p1Pad + 118,
        y: pH - m - 52,
        width: innerW - 180,
        height: 44,
        font: fonts.bold,
        size: 8.5,
        align: "center",
      },
    );
    drawBoxedCell(p1, rgb, {
      x: p1Pad + innerW - 56,
      y: pH - m - 64,
      width: 56,
      height: 58,
      text: "Photo",
      font: fonts.bold,
      size: 8.5,
      bg: [0.98, 0.98, 0.98],
    });

    let y1 = pH - m - 72;
    p1.drawLine({
      start: { x: p1Pad, y: y1 },
      end: { x: p1Pad + innerW, y: y1 },
      thickness: 1,
      color: rgb(0, 0, 0),
    });

    y1 -= 32;
    drawBoxedCell(p1, rgb, {
      x: p1Pad,
      y: y1,
      width: innerW,
      height: 26,
      text: `Awaas+ ID: ${regVal}  |  पंचायत: ${gpDisp}  |  ग्राम: ${vilVal || "......."}  |  Session: 2026-27  |  Priority: ${prioVal || "--"}  |  कोटि: ${catVal || "--"}`,
      font: fonts.bold,
      size: 7.5,
      align: "left",
      bg: [0.97, 0.98, 0.99],
      borderWidth: 0.7,
    });

    const p1Rows: Array<[string, string]> = [
      [`Beneficiary Name: ${benName}`, `House Hold Name: ${benName}`],
      [`Father/Husband Name: ${fatName}`, "Gender: Male / Female"],
      [`Aadhar No.: ${aadhaarVal || "........................."}`, `Job Card No.: ${jcVal || "........................."}`],
      [`Mobile No: ${mobVal || "...................."}`, "Owner Types: Self / Joint | Relation: .........."],
      ["Person With Disability: Yes / No", "If yes %PH Types: ........................"],
      ["Whether any member suffering from: Leprosy [ ]  Cancer [ ]  HIV/AIDS [ ]  None [ ✓ ]", ""],
      ["Whether Beneficiary wants to avail loan? Yes / No", "If Yes Loan Amount: .............. (10,000 - 70,000)"],
      ["Enrolled in Mason Training? Yes / No", "Use regional house design typology? Yes / No"],
    ];

    const halfW = innerW / 2;
    y1 -= 6;
    for (const [leftTxt, rightTxt] of p1Rows) {
      y1 -= 24;
      if (!rightTxt) {
        drawBoxedCell(p1, rgb, {
          x: p1Pad,
          y: y1,
          width: innerW,
          height: 24,
          text: leftTxt,
          font: fonts.regular,
          size: 8,
          align: "left",
        });
      } else {
        drawBoxedCell(p1, rgb, {
          x: p1Pad,
          y: y1,
          width: halfW,
          height: 24,
          text: leftTxt,
          font: fonts.regular,
          size: 8,
          align: "left",
        });
        drawBoxedCell(p1, rgb, {
          x: p1Pad + halfW,
          y: y1,
          width: halfW,
          height: 24,
          text: rightTxt,
          font: fonts.regular,
          size: 8,
          align: "left",
        });
      }
    }

    y1 -= 26;
    drawBoxedCell(p1, rgb, {
      x: p1Pad,
      y: y1,
      width: innerW,
      height: 20,
      text: "-:: House Site Details ::-",
      font: fonts.bold,
      size: 8.5,
      bg: [0.95, 0.96, 0.96],
    });
    const siteRows: Array<[string, string]> = [
      [`Plot No. / खाता-खेसरा: ${khataVal || "........................"}`, "Site Allotted By Govt: YES / NO"],
      ["If No, Whether Site Is Encroachment Land Of: Charagah / Pond / Common Land / No Encroachment", ""],
      [`Land Survey No.: ${khesraPart || khataVal || "........................"}`, "Extent Of House Site (sq. yards): .............."],
    ];
    for (const [l, r] of siteRows) {
      y1 -= 22;
      if (!r) {
        drawBoxedCell(p1, rgb, { x: p1Pad, y: y1, width: innerW, height: 22, text: l, font: fonts.regular, size: 7.8, align: "left" });
      } else {
        drawBoxedCell(p1, rgb, { x: p1Pad, y: y1, width: halfW, height: 22, text: l, font: fonts.regular, size: 7.8, align: "left" });
        drawBoxedCell(p1, rgb, { x: p1Pad + halfW, y: y1, width: halfW, height: 22, text: r, font: fonts.regular, size: 7.8, align: "left" });
      }
    }

    y1 -= 26;
    drawBoxedCell(p1, rgb, {
      x: p1Pad,
      y: y1,
      width: innerW,
      height: 20,
      text: "-:: Bank Account Details ::-",
      font: fonts.bold,
      size: 8.5,
      bg: [0.95, 0.96, 0.96],
    });
    const bankRows: Array<[string, string]> = [
      ["Bank Name: ........................................", "Branch Name: ........................................"],
      ["IFSC Code: ........................................", "A/C No: ............................................."],
      [`Account Holder Name (As per Bank Account): ${benName}`, ""],
    ];
    for (const [l, r] of bankRows) {
      y1 -= 22;
      if (!r) {
        drawBoxedCell(p1, rgb, { x: p1Pad, y: y1, width: innerW, height: 22, text: l, font: fonts.regular, size: 8, align: "left" });
      } else {
        drawBoxedCell(p1, rgb, { x: p1Pad, y: y1, width: halfW, height: 22, text: l, font: fonts.regular, size: 8, align: "left" });
        drawBoxedCell(p1, rgb, { x: p1Pad + halfW, y: y1, width: halfW, height: 22, text: r, font: fonts.regular, size: 8, align: "left" });
      }
    }

    const p1SigY = m + 16;
    const col4W = innerW / 4;
    drawSignatureImage(p1, supSigImg, p1Pad + col4W * 2, p1SigY + 28, col4W, 24, "center");
    drawSignatureImage(p1, bdoSigImg, p1Pad + col4W * 3, p1SigY + 28, col4W, 24, "center");
    const sigLabels1 = [
      "लाभुक का हस्ताक्षर /\nअंगूठे का निशान",
      `ग्रामीण आवास सहायक\n${assignedSahayak?.name ? `(${assignedSahayak.name}) ` : ""}${gpDisp}`,
      "ग्रामीण आवास पर्यवेक्षक\nखिजरसराय",
      "प्रति-हस्ताक्षर\nप्रखण्ड विकास पदाधिकारी, खिजरसराय",
    ];
    sigLabels1.forEach((lbl, idx) => {
      const sx = p1Pad + idx * col4W;
      p1.drawLine({
        start: { x: sx + 8, y: p1SigY + 26 },
        end: { x: sx + col4W - 8, y: p1SigY + 26 },
        thickness: 0.7,
        color: rgb(0, 0, 0),
      });
      drawTextAligned(p1, lbl, {
        x: sx + 2,
        y: p1SigY,
        width: col4W - 4,
        height: 24,
        font: fonts.bold,
        size: 6.8,
        align: "center",
      });
    });

    // ==================== PAGE 2: NAJARI NAKSHA & CHAUHADDI ====================
    const p2 = doc.addPage(A4_PORTRAIT);
    p2.drawRectangle({
      x: m,
      y: m,
      width: boxW,
      height: pH - m * 2,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1.2,
    });
    drawPmaygLogoVector(p2, fonts, rgb, p1Pad, pH - m - 48);
    drawTextAligned(
      p2,
      "प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 अन्तर्गत\nप्रस्तावित आवास स्थल का नजरी नक्शा एवं चौहद्दी प्रमाण-पत्र",
      {
        x: p1Pad + 118,
        y: pH - m - 48,
        width: innerW - 122,
        height: 38,
        font: fonts.bold,
        size: 10,
        align: "center",
      },
    );

    let y2 = pH - m - 58;
    p2.drawLine({ start: { x: p1Pad, y: y2 }, end: { x: p1Pad + innerW, y: y2 }, thickness: 1, color: rgb(0, 0, 0) });

    y2 -= 18;
    p2.drawText(safeText(fonts.bold, "1. लाभार्थी एवं स्थल का सामान्य विवरण"), { x: p1Pad, y: y2, size: 9.5, font: fonts.bold });

    const p2InfoRows: Array<[string, string]> = [
      [`लाभार्थी का नाम: ${benName}`, `पिता/पति का नाम: ${fatName}`],
      [`PMAY(G) ID: ${regVal}`, `वित्तीय वर्ष: 2026-27  |  Priority No.: ${prioVal || "-"}`],
      [`ग्राम/टोला: ${vilVal || "................"}`, `ग्राम पंचायत: ${gpDisp}`],
      ["प्रखंड: खिजरसराय", "जिला: गया"],
      [`खाता सं. / खसरा सं.: ${khataVal || "................"}`, "प्रस्तावित क्षेत्रफल: 25 वर्गमीटर / 269 वर्गफीट"],
    ];
    y2 -= 6;
    for (const [l, r] of p2InfoRows) {
      y2 -= 24;
      drawBoxedCell(p2, rgb, { x: p1Pad, y: y2, width: halfW, height: 24, text: l, font: fonts.regular, size: 8.2, align: "left" });
      drawBoxedCell(p2, rgb, { x: p1Pad + halfW, y: y2, width: halfW, height: 24, text: r, font: fonts.regular, size: 8.2, align: "left" });
    }

    y2 -= 22;
    p2.drawText(safeText(fonts.bold, "2. प्रस्तावित आवास स्थल का नजरी नक्शा (हस्तनिर्मित रेखाचित्र)"), { x: p1Pad, y: y2, size: 9.5, font: fonts.bold });
    y2 -= 215;
    p2.drawRectangle({ x: p1Pad, y: y2, width: innerW, height: 205, borderColor: rgb(0, 0, 0), borderWidth: 1 });
    drawTextAligned(p2, "उत्तर ↑", { x: p1Pad, y: y2 + 180, width: innerW, height: 20, font: fonts.bold, size: 9.5, align: "center" });
    drawTextAligned(p2, "पश्चिम ←", { x: p1Pad + 10, y: y2 + 92, width: 100, height: 20, font: fonts.bold, size: 9.5, align: "left" });
    drawTextAligned(p2, "(यहाँ नजरी नक्शा बनाएं)", { x: p1Pad, y: y2 + 92, width: innerW, height: 20, font: fonts.regular, size: 8.5, align: "center" });
    drawTextAligned(p2, "→ पूर्व", { x: p1Pad + innerW - 110, y: y2 + 92, width: 100, height: 20, font: fonts.bold, size: 9.5, align: "right" });
    drawTextAligned(p2, "↓ दक्षिण", { x: p1Pad, y: y2 + 8, width: innerW, height: 20, font: fonts.bold, size: 9.5, align: "center" });

    y2 -= 22;
    p2.drawText(safeText(fonts.bold, "3. प्रस्तावित भूमि की चौहद्दी (सीमा विवरण)"), { x: p1Pad, y: y2, size: 9.5, font: fonts.bold });
    const chW = innerW / 4;
    y2 -= 24;
    ["उत्तर (North)", "दक्षिण (South)", "पूर्व (East)", "पश्चिम (West)"].forEach((lbl, i) => {
      drawBoxedCell(p2, rgb, { x: p1Pad + i * chW, y: y2, width: chW, height: 20, text: lbl, font: fonts.bold, size: 8, bg: [0.95, 0.96, 0.96] });
    });
    y2 -= 32;
    [northVal, southVal, eastVal, westVal].forEach((val, i) => {
      drawBoxedCell(p2, rgb, { x: p1Pad + i * chW, y: y2, width: chW, height: 32, text: val || "-", font: fonts.bold, size: 8, maxLines: 2 });
    });

    y2 -= 24;
    p2.drawText(safeText(fonts.bold, "4. घोषणा एवं भौतिक सत्यापन"), { x: p1Pad, y: y2, size: 9.5, font: fonts.bold });
    drawTextAligned(
      p2,
      "प्रमाणित किया जाता है कि उपरोक्त दर्शायी गई भूमि लाभार्थी के वैध स्वामित्व एवं दखल-कब्जे में है तथा किसी भी प्रकार के भूमि विवाद से मुक्त है। नजरी नक्शा एवं चौहद्दी का मिलान स्थल पर भौतिक रूप से सही पाया गया है।",
      { x: p1Pad, y: y2 - 42, width: innerW, height: 36, font: fonts.regular, size: 8.3, align: "left", maxLines: 3 },
    );

    const p2SigY = m + 18;
    p2.drawLine({ start: { x: p1Pad + 20, y: p2SigY + 26 }, end: { x: p1Pad + 210, y: p2SigY + 26 }, thickness: 0.7, color: rgb(0, 0, 0) });
    p2.drawLine({ start: { x: p1Pad + innerW - 210, y: p2SigY + 26 }, end: { x: p1Pad + innerW - 20, y: p2SigY + 26 }, thickness: 0.7, color: rgb(0, 0, 0) });
    drawTextAligned(p2, "लाभार्थी के हस्ताक्षर / अंगूठे का निशान", { x: p1Pad + 20, y: p2SigY, width: 190, height: 22, font: fonts.bold, size: 8, align: "center" });
    drawTextAligned(p2, `ग्रामीण आवास सहायक\n${assignedSahayak?.name ? `(${assignedSahayak.name})` : "(हस्ताक्षर एवं मुहर)"}`, { x: p1Pad + innerW - 210, y: p2SigY, width: 190, height: 22, font: fonts.bold, size: 8, align: "center" });

    // ==================== PAGE 3: AFFIDAVIT (SHAPATH-PATRA) ====================
    const p3 = doc.addPage(A4_PORTRAIT);
    p3.drawRectangle({
      x: m,
      y: m,
      width: boxW,
      height: pH - m * 2,
      borderColor: rgb(0, 0, 0),
      borderWidth: 1.2,
    });
    drawPmaygLogoVector(p3, fonts, rgb, p1Pad, pH - m - 48);
    drawTextAligned(
      p3,
      "प्रधानमंत्री आवास योजना (ग्रामीण) के आवास प्लस 2.0 2024 सूची अन्तर्गत\nलाभ प्राप्त करने वाले लाभार्थी का शपथ-पत्र ।\nशपथ-पत्र",
      {
        x: p1Pad + 118,
        y: pH - m - 52,
        width: innerW - 180,
        height: 44,
        font: fonts.bold,
        size: 9.5,
        align: "center",
      },
    );
    drawBoxedCell(p3, rgb, {
      x: p1Pad + innerW - 56,
      y: pH - m - 64,
      width: 56,
      height: 58,
      text: "PHOTO",
      font: fonts.bold,
      size: 8.5,
      bg: [0.98, 0.98, 0.98],
    });

    let y3 = pH - m - 72;
    p3.drawLine({ start: { x: p1Pad, y: y3 }, end: { x: p1Pad + innerW, y: y3 }, thickness: 1, color: rgb(0, 0, 0) });

    const intro = `मैं ${benName || "...................."}, पिता/पति- ${fatName || "...................."}, PMAY(G) ID- ${regVal}, कोटि- ${catVal || "......"}, ग्राम/टोला- ${vilVal || "................"}, ग्राम पंचायत- ${gpDisp}, प्रखण्ड- खिजरसराय, जिला- गया का स्थायी निवासी हूँ। मैं यह सच-सच हलफन बयान करता / करती हूँ-`;
    y3 -= 50;
    drawTextAligned(p3, intro, { x: p1Pad, y: y3, width: innerW, height: 46, font: fonts.regular, size: 8.8, align: "left", maxLines: 4 });

    const points = [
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
    ];
    y3 -= 8;
    for (const pt of points) {
      y3 -= 21;
      drawTextAligned(p3, pt, { x: p1Pad + 4, y: y3, width: innerW - 8, height: 19, font: fonts.regular, size: 8.4, align: "left", maxLines: 2 });
    }

    y3 -= 48;
    drawBoxedCell(p3, rgb, {
      x: p1Pad,
      y: y3,
      width: innerW,
      height: 40,
      text: `खाता संख्या: ${khataPart || "............"}   |   खेसरा संख्या: ${khesraPart || "............"}\nचौहद्दी :- उत्तर: ${northVal || "........"} | दक्षिण: ${southVal || "........"} | पूरब: ${eastVal || "........"} | पश्चिम: ${westVal || "........"}`,
      font: fonts.bold,
      size: 8.2,
      align: "left",
      bg: [0.98, 0.98, 0.98],
      maxLines: 2,
    });

    y3 -= 40;
    drawTextAligned(
      p3,
      "मैं घोषणा करता / करती हूँ कि कंडिका 01 से 14 तक उपरोक्त बिन्दु सत्य हैं। यदि भविष्य में गलत पाया जाता है तो मैं उचित कानूनी कार्रवाई के लिए उत्तरदायी होऊँगा।",
      { x: p1Pad, y: y3, width: innerW, height: 32, font: fonts.bold, size: 8.3, align: "left", maxLines: 3 },
    );

    const p3SigY = m + 18;
    p3.drawLine({ start: { x: p1Pad + innerW - 210, y: p3SigY + 24 }, end: { x: p1Pad + innerW - 10, y: p3SigY + 24 }, thickness: 0.8, color: rgb(0, 0, 0) });
    drawTextAligned(p3, "लाभार्थी का हस्ताक्षर / अंगूठा का निशान", {
      x: p1Pad + innerW - 210,
      y: p3SigY,
      width: 200,
      height: 20,
      font: fonts.bold,
      size: 8.5,
      align: "center",
    });

    const pdfBytes = await doc.save();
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

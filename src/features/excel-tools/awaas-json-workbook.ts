import type { CellObject, Range as XlsxRange } from "xlsx-js-style";

export type XlsxModule = typeof import("xlsx-js-style");

export interface AwaasJsonWorkbookRow {
  awaasplusId: string;
  beneficiaryName: string;
  jobCardNumber: string;
}

const MIN_DATA_ENTRY_ROWS = 500;

const THIN_BORDER = {
  top: { style: "thin", color: { rgb: "CBD5E1" } },
  bottom: { style: "thin", color: { rgb: "CBD5E1" } },
  left: { style: "thin", color: { rgb: "CBD5E1" } },
  right: { style: "thin", color: { rgb: "CBD5E1" } },
};

const HEADER_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "FFFFFF" } },
  fill: { patternType: "solid", fgColor: { rgb: "1E3A5F" } },
  alignment: { horizontal: "center", vertical: "center", wrapText: true },
  border: {
    top: { style: "thin", color: { rgb: "0F172A" } },
    bottom: { style: "medium", color: { rgb: "0F172A" } },
    left: { style: "thin", color: { rgb: "334155" } },
    right: { style: "thin", color: { rgb: "334155" } },
  },
};

const SNO_BASE_STYLE = {
  font: { name: "Calibri", sz: 11, bold: false, color: { rgb: "334155" } },
  alignment: { horizontal: "center", vertical: "center" },
  border: THIN_BORDER,
};

const SNO_ZEBRA_STYLE = {
  ...SNO_BASE_STYLE,
  fill: { patternType: "solid", fgColor: { rgb: "F8FAFC" } },
};

const TEXT_CELL_STYLE = {
  font: { name: "Calibri", sz: 11, bold: false, color: { rgb: "0F172A" } },
  alignment: { horizontal: "left", vertical: "center" },
  border: THIN_BORDER,
};

const JSON_CELL_STYLE = {
  font: { name: "Consolas", sz: 10.5, bold: false, color: { rgb: "0F172A" } },
  fill: { patternType: "solid", fgColor: { rgb: "F1F5F9" } },
  alignment: { horizontal: "left", vertical: "center" },
  border: THIN_BORDER,
};

const STATUS_READY_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "166534" } },
  fill: { patternType: "solid", fgColor: { rgb: "DCFCE7" } },
  alignment: { horizontal: "center", vertical: "center" },
  border: THIN_BORDER,
};

const STATUS_INCOMPLETE_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "991B1B" } },
  fill: { patternType: "solid", fgColor: { rgb: "FEE2E2" } },
  alignment: { horizontal: "center", vertical: "center" },
  border: THIN_BORDER,
};

const STATUS_EMPTY_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "475569" } },
  alignment: { horizontal: "center", vertical: "center" },
  border: THIN_BORDER,
};

const GUIDE_TITLE_STYLE = {
  font: { name: "Calibri", sz: 13, bold: true, color: { rgb: "FFFFFF" } },
  fill: { patternType: "solid", fgColor: { rgb: "1E3A5F" } },
  alignment: { horizontal: "center", vertical: "center" },
  border: THIN_BORDER,
};

const GUIDE_SECTION_STYLE = {
  font: { name: "Calibri", sz: 12, bold: true, color: { rgb: "1E3A5F" } },
  alignment: { horizontal: "left", vertical: "center" },
};

const GUIDE_METRIC_LABEL_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "0F172A" } },
  alignment: { horizontal: "left", vertical: "center" },
  border: THIN_BORDER,
};

const GUIDE_STEP_LABEL_STYLE = {
  font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "1E3A5F" } },
  fill: { patternType: "solid", fgColor: { rgb: "F8FAFC" } },
  alignment: { horizontal: "left", vertical: "center" },
  border: THIN_BORDER,
};

const GUIDE_STEP_TEXT_STYLE = {
  font: { name: "Calibri", sz: 11, bold: false, color: { rgb: "1E293B" } },
  alignment: { horizontal: "left", vertical: "center", wrapText: true },
  border: THIN_BORDER,
};

interface CfbFileEntry {
  name: string;
  content: number[] | Uint8Array;
  size: number;
}

interface CfbArchive {
  FileIndex: CfbFileEntry[];
}

interface CfbApi {
  read: (data: Uint8Array, opts: { type: "array" }) => CfbArchive;
  write: (cfb: CfbArchive, opts: { type: "array"; fileType: "zip" }) => ArrayBuffer | Uint8Array;
}

function textCell(value: string, style: Record<string, unknown>, numFmt?: string): CellObject {
  const cell: CellObject = { t: "s", v: value, s: style };
  if (numFmt) cell.z = numFmt;
  return cell;
}

function buildDataEntrySheet(
  XLSX: XlsxModule,
  rows: AwaasJsonWorkbookRow[],
): {
  ws: ReturnType<XlsxModule["utils"]["aoa_to_sheet"]>;
  lastRow: number;
  readyCount: number;
  incompleteCount: number;
} {
  const dataRowCount = Math.max(MIN_DATA_ENTRY_ROWS, rows.length);
  const lastRow = dataRowCount + 1;
  let readyCount = 0;
  let incompleteCount = 0;

  const aoa: CellObject[][] = [
    [
      textCell("S. No.", HEADER_STYLE),
      textCell("Awaasplus ID", HEADER_STYLE),
      textCell("Beneficiary Name (Optional)", HEADER_STYLE),
      textCell("Job Card Number", HEADER_STYLE),
      textCell("Auto JSON Code (Copy This)", HEADER_STYLE),
      textCell("Status", HEADER_STYLE),
    ],
  ];

  const rowHeights: Array<{ hpt: number }> = [{ hpt: 28 }];

  for (let i = 0; i < dataRowCount; i++) {
    const excelRow = i + 2;
    const item = rows[i];
    const cleanId = item ? item.awaasplusId.trim() : "";
    const benName = item ? item.beneficiaryName.trim() : "";
    const jcNo = item ? item.jobCardNumber.trim().toUpperCase() : "";
    const hasAny = cleanId !== "" || jcNo !== "";
    const hasBoth = cleanId !== "" && jcNo !== "";

    if (hasBoth) readyCount++;
    else if (hasAny) incompleteCount++;

    const snoFormula = `IF(OR(B${excelRow}<>"",D${excelRow}<>""), ROW()-1, "")`;
    const jsonFormula = `IF(AND(TRIM(B${excelRow})<>"", TRIM(D${excelRow})<>""), "{ id: """ & TRIM(B${excelRow}) & """, jobcard: """ & TRIM(D${excelRow}) & """ },", "")`;
    const statusFormula = `IF(AND(TRIM(B${excelRow})="", TRIM(D${excelRow})=""), "", IF(OR(TRIM(B${excelRow})="", TRIM(D${excelRow})=""), "Incomplete", "Ready"))`;

    const snoStyle = excelRow % 2 === 1 ? SNO_ZEBRA_STYLE : SNO_BASE_STYLE;
    const snoCell: CellObject = hasAny
      ? { t: "n", v: i + 1, f: snoFormula, s: snoStyle }
      : { t: "s", v: "", f: snoFormula, s: snoStyle };

    const jsonCached = hasBoth ? `{ id: "${cleanId}", jobcard: "${jcNo}" },` : "";
    const statusCached = !hasAny ? "" : hasBoth ? "Ready" : "Incomplete";
    const statusStyle =
      statusCached === "Ready"
        ? STATUS_READY_STYLE
        : statusCached === "Incomplete"
          ? STATUS_INCOMPLETE_STYLE
          : STATUS_EMPTY_STYLE;

    aoa.push([
      snoCell,
      textCell(cleanId, TEXT_CELL_STYLE, "@"),
      textCell(benName, TEXT_CELL_STYLE),
      textCell(jcNo, TEXT_CELL_STYLE, "@"),
      { t: "s", v: jsonCached, f: jsonFormula, s: JSON_CELL_STYLE },
      { t: "s", v: statusCached, f: statusFormula, s: statusStyle },
    ]);
    rowHeights.push({ hpt: 20 });
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!autofilter"] = { ref: `A1:F${lastRow}` };
  ws["!cols"] = [{ wch: 8 }, { wch: 18 }, { wch: 30 }, { wch: 34 }, { wch: 58 }, { wch: 14 }];
  ws["!rows"] = rowHeights;

  return { ws, lastRow, readyCount, incompleteCount };
}

function buildInstructionsSheet(
  XLSX: XlsxModule,
  opts: {
    selectedCount: number;
    lastRow: number;
    readyCount: number;
    incompleteCount: number;
  },
): ReturnType<XlsxModule["utils"]["aoa_to_sheet"]> {
  const { selectedCount, lastRow, readyCount, incompleteCount } = opts;
  const emptyCell = (style?: Record<string, unknown>): CellObject =>
    style ? { t: "s", v: "", s: style } : { t: "s", v: "" };

  const step1Text =
    selectedCount > 0
      ? `Data_Entry sheet mein aapke ${selectedCount} chayanit entries pehle se bhare hue hain (zaroorat ho to Row 2 se edit ya naya data paste karein).`
      : "Data_Entry sheet mein jayein aur Row 2-3 ke sample data ko hatakar apna data paste karein.";

  const steps: Array<[string, string]> = [
    ["Step 1:", step1Text],
    [
      "Step 2:",
      "Column B mein 'Awaasplus ID' aur Column D mein exact 'Job Card Number' daalein (Column C optional hai).",
    ],
    [
      "Step 3:",
      "Column E ('Auto JSON Code') apne aap ban jayega aur Column F mein 'Ready' (Green) dikhayega.",
    ],
    ["Step 4:", "Column E ke sabhi 'Ready' cells ko select karke Copy (Ctrl + C) karein."],
    [
      "Step 5:",
      "Tampermonkey script mein 'const rawData = [ ... ];' ke andar paste karein aur aakhiri line ka comma (,) hata dein.",
    ],
    [
      "Step 6:",
      "Script save karein aur pehle 2-3 entries 'Safe Mode' (Auto-Update unchecked) mein verify karein.",
    ],
  ];

  const aoa: CellObject[][] = [
    [
      textCell("PMAY-G Job Card Auto Verifier — Excel Template & Guide", GUIDE_TITLE_STYLE),
      emptyCell(GUIDE_TITLE_STYLE),
      emptyCell(GUIDE_TITLE_STYLE),
      emptyCell(GUIDE_TITLE_STYLE),
    ],
    [emptyCell(), emptyCell(), emptyCell(), emptyCell()],
    [textCell("Live Data Summary", GUIDE_SECTION_STYLE), emptyCell(), emptyCell(), emptyCell()],
    [
      textCell("Total Ready Entries", GUIDE_METRIC_LABEL_STYLE),
      {
        t: "n",
        v: readyCount,
        f: `COUNTIF(Data_Entry!F2:F${lastRow}, "Ready")`,
        s: STATUS_READY_STYLE,
      },
      emptyCell(),
      emptyCell(),
    ],
    [
      textCell("Incomplete Entries (Missing ID or Job Card)", GUIDE_METRIC_LABEL_STYLE),
      {
        t: "n",
        v: incompleteCount,
        f: `COUNTIF(Data_Entry!F2:F${lastRow}, "Incomplete")`,
        s: STATUS_INCOMPLETE_STYLE,
      },
      emptyCell(),
      emptyCell(),
    ],
    [emptyCell(), emptyCell(), emptyCell(), emptyCell()],
    [emptyCell(), emptyCell(), emptyCell(), emptyCell()],
    [
      textCell("Kaise Use Karein (Step-by-Step):", GUIDE_SECTION_STYLE),
      emptyCell(),
      emptyCell(),
      emptyCell(),
    ],
    ...steps.map(([label, desc]) => [
      textCell(label, GUIDE_STEP_LABEL_STYLE),
      textCell(desc, GUIDE_STEP_TEXT_STYLE),
      emptyCell(GUIDE_STEP_TEXT_STYLE),
      emptyCell(GUIDE_STEP_TEXT_STYLE),
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const merges: XlsxRange[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 8, c: 1 }, e: { r: 8, c: 3 } },
    { s: { r: 9, c: 1 }, e: { r: 9, c: 3 } },
    { s: { r: 10, c: 1 }, e: { r: 10, c: 3 } },
    { s: { r: 11, c: 1 }, e: { r: 11, c: 3 } },
    { s: { r: 12, c: 1 }, e: { r: 12, c: 3 } },
    { s: { r: 13, c: 1 }, e: { r: 13, c: 3 } },
  ];
  ws["!merges"] = merges;
  ws["!cols"] = [{ wch: 44 }, { wch: 24 }, { wch: 34 }, { wch: 44 }];
  ws["!rows"] = [
    { hpt: 32 },
    { hpt: 12 },
    { hpt: 24 },
    { hpt: 22 },
    { hpt: 22 },
    { hpt: 12 },
    { hpt: 12 },
    { hpt: 24 },
    { hpt: 24 },
    { hpt: 24 },
    { hpt: 24 },
    { hpt: 24 },
    { hpt: 24 },
    { hpt: 24 },
  ];

  return ws;
}

function toUint8Array(data: ArrayBuffer | Uint8Array): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

/** Injects Excel freeze pane, Ready/Incomplete conditional formatting, and fullCalcOnLoad into OOXML entries. */
function enhanceWorkbookOoxml(XLSX: XlsxModule, rawBytes: Uint8Array, lastRow: number): Uint8Array {
  const cfbApi = (XLSX as unknown as { CFB?: CfbApi }).CFB;
  if (!cfbApi?.read || !cfbApi?.write) return rawBytes;

  try {
    const cfb = cfbApi.read(rawBytes, { type: "array" });
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    for (const entry of cfb.FileIndex) {
      if (entry.name === "sheet1.xml") {
        let xml = decoder.decode(
          entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content),
        );
        xml = xml.replace(
          '<sheetView workbookViewId="0"/>',
          '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>',
        );
        const cfXml = `<conditionalFormatting sqref="F2:F${lastRow}"><cfRule type="cellIs" dxfId="0" priority="1" operator="equal"><formula>"Ready"</formula></cfRule><cfRule type="cellIs" dxfId="1" priority="2" operator="equal"><formula>"Incomplete"</formula></cfRule></conditionalFormatting>`;
        if (xml.includes("<ignoredErrors>")) {
          xml = xml.replace("<ignoredErrors>", `${cfXml}<ignoredErrors>`);
        } else {
          xml = xml.replace("</worksheet>", `${cfXml}</worksheet>`);
        }
        const encoded = encoder.encode(xml);
        entry.content = Array.from(encoded);
        entry.size = encoded.length;
      } else if (entry.name === "styles.xml") {
        let xml = decoder.decode(
          entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content),
        );
        const dxfsXml =
          '<dxfs count="2"><dxf><font><b/><color rgb="FF166534"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/><bgColor rgb="FFDCFCE7"/></patternFill></fill></dxf><dxf><font><b/><color rgb="FF991B1B"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor rgb="FFFEE2E2"/></patternFill></fill></dxf></dxfs>';
        if (xml.includes('<dxfs count="0"/>')) {
          xml = xml.replace('<dxfs count="0"/>', dxfsXml);
        }
        const encoded = encoder.encode(xml);
        entry.content = Array.from(encoded);
        entry.size = encoded.length;
      } else if (entry.name === "workbook.xml") {
        let xml = decoder.decode(
          entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content),
        );
        if (!xml.includes("<calcPr")) {
          xml = xml.replace(
            "</workbook>",
            '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
          );
          const encoded = encoder.encode(xml);
          entry.content = Array.from(encoded);
          entry.size = encoded.length;
        }
      }
    }

    return toUint8Array(cfbApi.write(cfb, { type: "array", fileType: "zip" }));
  } catch {
    return rawBytes;
  }
}

/** Builds the 2-sheet Awaas+ Job Card JSON workbook (.xlsx) with live Excel formulas. */
export function buildAwaasJsonWorkbookBytes(
  XLSX: XlsxModule,
  rows: AwaasJsonWorkbookRow[],
): Uint8Array {
  const { ws: dataWs, lastRow, readyCount, incompleteCount } = buildDataEntrySheet(XLSX, rows);
  const guideWs = buildInstructionsSheet(XLSX, {
    selectedCount: rows.length,
    lastRow,
    readyCount,
    incompleteCount,
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, dataWs, "Data_Entry");
  XLSX.utils.book_append_sheet(wb, guideWs, "Instructions_Summary");

  const rawOut = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer | Uint8Array;
  return enhanceWorkbookOoxml(XLSX, toUint8Array(rawOut), lastRow);
}

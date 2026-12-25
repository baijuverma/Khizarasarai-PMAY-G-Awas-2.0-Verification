import * as v from "valibot";
import {
  DEFAULT_PANCHAYATS,
  formatPanchayatDisplay,
  getPanchayatInfo,
  getSahayakForPanchayat,
  hasActualJobCard,
  type BeneficiaryRecord,
  type PanchayatInfo,
  type SahayakConfig,
} from "@shared/lib";

export const RegistrationFormDataSchema = v.object({
  benId: v.string(),
  beneficiaryName: v.string(),
  householdName: v.string(),
  fatherHusbandName: v.string(),
  panchayatCode: v.string(),
  panchayatHindi: v.string(),
  panchayatDisplay: v.string(),
  village: v.string(),
  wardNo: v.string(),
  session: v.string(),
  financialYear: v.string(),
  priorityNo: v.string(),
  category: v.string(),
  aadhaarNo: v.string(),
  jobCardNo: v.string(),
  mobileNo: v.string(),
  khataNo: v.string(),
  khesraNo: v.string(),
  khataKhesra: v.string(),
  chauhaddiNorth: v.string(),
  chauhaddiSouth: v.string(),
  chauhaddiEast: v.string(),
  chauhaddiWest: v.string(),
  blockName: v.string(),
  subdivisionName: v.string(),
  districtName: v.string(),
  proposedArea: v.string(),
  sahayakName: v.string(),
  hasSahayakSig: v.boolean(),
  hasBdoSig: v.boolean(),
});

export type RegistrationFormData = v.InferOutput<typeof RegistrationFormDataSchema>;

export interface KhataKhesraParts {
  khata: string;
  khesra: string;
  combined: string;
}

function cleanText(raw: unknown): string {
  const s = String(raw ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const up = s.toUpperCase();
  if (!s || s === "-" || s === "--" || up === "NA" || up === "N/A" || up === "NULL") {
    return "";
  }
  return s;
}

/** Splits combined Khata/Khesra strings like "69/819" or "खाता- 12, खेसरा- 456" into parts. */
export function parseKhataKhesraParts(raw: unknown): KhataKhesraParts {
  const combined = cleanText(raw);
  if (!combined) return { khata: "", khesra: "", combined: "" };

  const labeledKhata = combined.match(
    /(?:खाता|khata)(?:\s*(?:सं\.?|स\.?|no\.?)?)?\s*[:-]?\s*([^\s,;]+)/i,
  );
  const labeledKhesra = combined.match(
    /(?:खेसरा|खसरा|khesra|khasra|plot)(?:\s*(?:सं\.?|स\.?|no\.?)?)?\s*[:-]?\s*([^\s,;]+)/i,
  );
  if (labeledKhata || labeledKhesra) {
    return {
      khata: cleanText(labeledKhata?.[1]?.replace(/[,;]+$/, "")),
      khesra: cleanText(labeledKhesra?.[1]?.replace(/[,;]+$/, "")),
      combined,
    };
  }

  if (combined.includes("/")) {
    const parts = combined.split("/");
    return {
      khata: cleanText(parts[0]),
      khesra: cleanText(parts.slice(1).join("/")),
      combined,
    };
  }

  if (combined.includes(",")) {
    const parts = combined.split(",");
    return {
      khata: cleanText(parts[0]),
      khesra: cleanText(parts.slice(1).join(",")),
      combined,
    };
  }

  return { khata: combined, khesra: "", combined };
}

/** Extracts an explicit ward number from a village/ward label when present. */
export function extractWardFromVillage(villageRaw: unknown): string {
  const s = cleanText(villageRaw);
  if (!s) return "";
  const m = s.match(/(?:ward|वार्ड)\s*(?:no\.?|नं\.?|सं\.?|संख्या)?\s*[:-]?\s*(\d{1,3})/i);
  return m ? m[1] : "";
}

/** Builds sanitized download filename containing Ben ID and Beneficiary Name: <BEN_ID>_<NAME>.pdf. */
export function buildRegistrationPdfFilename(
  rec: Pick<BeneficiaryRecord, "id" | "regNo" | "name">,
): string {
  const cleanPart = (val: unknown) =>
    Array.from(String(val ?? ""), (ch) => (ch.charCodeAt(0) < 32 ? "_" : ch))
      .join("")
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/\.+$/g, "");

  const benId = cleanPart(rec.regNo || rec.id) || "BENEFICIARY";
  const benName = cleanPart(rec.name);
  return benName ? `${benId}_${benName}.pdf` : `${benId}_Registration_Form.pdf`;
}

export interface BuildRegistrationDataContext {
  masterPanchayats?: PanchayatInfo[];
  sahayaks?: SahayakConfig[];
  hasSahayakSig?: boolean;
  hasBdoSig?: boolean;
  sessionYear?: string;
}

/** Maps a BeneficiaryRecord + portal context into validated JSON payload for Typst /data.json. */
export function buildRegistrationFormData(
  rec: BeneficiaryRecord,
  ctx: BuildRegistrationDataContext = {},
): RegistrationFormData {
  const masterGps = ctx.masterPanchayats ?? DEFAULT_PANCHAYATS;
  const gpInfo = getPanchayatInfo(rec.panchayat, masterGps);
  const gpDisplay = cleanText(formatPanchayatDisplay(rec.panchayat, masterGps));
  const sahayak = ctx.sahayaks
    ? getSahayakForPanchayat(rec.panchayat, ctx.sahayaks, masterGps)
    : null;
  const kk = parseKhataKhesraParts(rec.khataKhesra);
  const benName = cleanText(rec.name);
  const session = cleanText(ctx.sessionYear) || "2026-27";

  const candidate: RegistrationFormData = {
    benId: cleanText(rec.regNo || rec.id),
    beneficiaryName: benName,
    householdName: benName,
    fatherHusbandName: cleanText(rec.father),
    panchayatCode: cleanText(gpInfo.code || rec.panchayat),
    panchayatHindi: cleanText(gpInfo.hi),
    panchayatDisplay: gpDisplay,
    village: cleanText(rec.village),
    wardNo: extractWardFromVillage(rec.village),
    session,
    financialYear: session,
    priorityNo: cleanText(rec.priorityOrder),
    category: cleanText(rec.category),
    aadhaarNo: cleanText(rec.aadhaarNo),
    jobCardNo: hasActualJobCard(rec.jobCard) ? cleanText(rec.jobCard) : "",
    mobileNo: cleanText(rec.mobile),
    khataNo: kk.khata,
    khesraNo: kk.khesra,
    khataKhesra: kk.combined,
    chauhaddiNorth: cleanText(rec.chauhaddiNorth),
    chauhaddiSouth: cleanText(rec.chauhaddiSouth),
    chauhaddiEast: cleanText(rec.chauhaddiEast),
    chauhaddiWest: cleanText(rec.chauhaddiWest),
    blockName: "खिजरसराय",
    subdivisionName: "नीमचक बथानी",
    districtName: "गया",
    proposedArea: "25 वर्गमीटर / 269 वर्गफीट",
    sahayakName: cleanText(sahayak?.name || rec.sahayakName),
    hasSahayakSig: Boolean(ctx.hasSahayakSig),
    hasBdoSig: Boolean(ctx.hasBdoSig),
  };

  return v.parse(RegistrationFormDataSchema, candidate);
}

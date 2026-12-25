import * as v from "valibot";
import {
  DEFAULT_PANCHAYATS,
  REMAND_INELIGIBLE_CRITERIA,
  getPanchayatInfo,
  getSahayakForPanchayat,
  isPlaceholderOrEligibleRemark,
  resolveMatchedCriteriaIndices,
  type BeneficiaryRecord,
  type PanchayatInfo,
  type SahayakConfig,
} from "@shared/lib";

export { REMAND_INELIGIBLE_CRITERIA, isPlaceholderOrEligibleRemark, resolveMatchedCriteriaIndices };

export const IneligibleRemandDataSchema = v.object({
  abhilekhNo: v.string(),
  actionDate: v.string(),
  gramSabhaDate: v.string(),
  forwardDate: v.string(),
  ddcDate: v.string(),
  sahayakName: v.string(),
  supervisorName: v.string(),
  panchayatHindi: v.string(),
  beneficiaryName: v.string(),
  fatherHusbandName: v.string(),
  village: v.string(),
  tola: v.string(),
  priorityNo: v.string(),
  benId: v.string(),
  showReason: v.boolean(),
  ineligibleReason: v.string(),
  matchedCriteria: v.array(v.number()),
  sahSigPath: v.string(),
  supSigPath: v.string(),
  bdoSigPath: v.string(),
  ddcSigPath: v.string(),
});

export type IneligibleRemandData = v.InferOutput<typeof IneligibleRemandDataSchema>;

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

/** Cleans stored rejectionReason / remarks for Remand PDF output (drops stale "योग्य" notes). */
export function resolveSanitizedIneligibleReason(
  rec: Pick<BeneficiaryRecord, "rejectionReason" | "remarks">,
  reasonOverride?: string,
): string {
  const candidate = cleanText(reasonOverride ?? (rec.rejectionReason || rec.remarks));
  if (!candidate || isPlaceholderOrEligibleRemark(candidate)) return "";
  return candidate;
}

/** Splits optional Tola/Ward suffix from a village string when explicitly labeled. */
export function extractVillageAndTola(
  villageRaw: unknown,
  tolaOverride?: unknown,
): { village: string; tola: string } {
  const explicitTola = cleanText(tolaOverride);
  const raw = cleanText(villageRaw);
  if (!raw) return { village: "", tola: explicitTola };
  if (explicitTola) return { village: raw, tola: explicitTola };

  const tolaMatch = raw.match(/^(.+?)\s*[,(-]?\s*(?:टोला|tola)\s*[:-]?\s*([^)]+)\)?$/i);
  if (tolaMatch) {
    return {
      village: cleanText(tolaMatch[1]),
      tola: cleanText(tolaMatch[2]),
    };
  }
  return { village: raw, tola: "" };
}

/** Builds sanitized download filename with Ben ID, Name, and REMAND: <BEN_ID>_<NAME>_REMAND.pdf. */
export function buildRemandPdfFilename(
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
  return benName ? `${benId}_${benName}_REMAND.pdf` : `${benId}_REMAND.pdf`;
}

export interface BuildIneligibleRemandContext {
  masterPanchayats?: PanchayatInfo[];
  sahayaks?: SahayakConfig[];
  supervisorName?: string;
  abhilekhNo?: string;
  actionDate?: string;
  gramSabhaDate?: string;
  forwardDate?: string;
  ddcDate?: string;
  tola?: string;
  showReason?: boolean;
  reasonOverride?: string;
  sahSigPath?: string;
  supSigPath?: string;
  bdoSigPath?: string;
  ddcSigPath?: string;
}

/** Maps a BeneficiaryRecord + portal context into validated JSON payload for Typst /data.json. */
export function buildIneligibleRemandData(
  rec: BeneficiaryRecord,
  ctx: BuildIneligibleRemandContext = {},
): IneligibleRemandData {
  const masterGps = ctx.masterPanchayats ?? DEFAULT_PANCHAYATS;
  const gpInfo = getPanchayatInfo(rec.panchayat, masterGps);
  const sahayak = ctx.sahayaks
    ? getSahayakForPanchayat(rec.panchayat, ctx.sahayaks, masterGps)
    : null;
  const { village, tola } = extractVillageAndTola(rec.village, ctx.tola);
  const showReason = ctx.showReason !== false;
  const ineligibleReason = resolveSanitizedIneligibleReason(rec, ctx.reasonOverride);
  const matchedCriteria = showReason ? resolveMatchedCriteriaIndices(ineligibleReason) : [];

  const candidate: IneligibleRemandData = {
    abhilekhNo: cleanText(ctx.abhilekhNo),
    actionDate: cleanText(ctx.actionDate),
    gramSabhaDate: cleanText(ctx.gramSabhaDate),
    forwardDate: cleanText(ctx.forwardDate),
    ddcDate: cleanText(ctx.ddcDate),
    sahayakName: cleanText(sahayak?.name || rec.sahayakName),
    supervisorName: cleanText(ctx.supervisorName) || "पंकज कुमार",
    panchayatHindi: cleanText(gpInfo.hi || gpInfo.code || rec.panchayat),
    beneficiaryName: cleanText(rec.name),
    fatherHusbandName: cleanText(rec.father),
    village,
    tola,
    priorityNo: cleanText(rec.priorityOrder),
    benId: cleanText(rec.regNo || rec.id),
    showReason,
    ineligibleReason,
    matchedCriteria,
    sahSigPath: cleanText(ctx.sahSigPath),
    supSigPath: cleanText(ctx.supSigPath),
    bdoSigPath: cleanText(ctx.bdoSigPath),
    ddcSigPath: cleanText(ctx.ddcSigPath),
  };

  return v.parse(IneligibleRemandDataSchema, candidate);
}

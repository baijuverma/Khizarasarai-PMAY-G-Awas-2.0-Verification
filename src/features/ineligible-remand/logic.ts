import * as v from "valibot";
import {
  DEFAULT_PANCHAYATS,
  getPanchayatInfo,
  getSahayakForPanchayat,
  type BeneficiaryRecord,
  type PanchayatInfo,
  type SahayakConfig,
} from "@shared/lib";

export const REMAND_INELIGIBLE_CRITERIA: readonly string[] = [
  "पक्की छत और / या पक्की दीवारों वाले मकान।",
  "दो या दो से अधिक कमरों के मकान।",
  "मोटरयुक्त तिपहिया / चौपहिया वाहन।",
  "मशीनी तिपहिया / चौपहिया कृषि उपकरण इत्यादि।",
  "50,000 रु० अथवा इससे अधिक ऋण सीमा वाले किसान क्रेडिट कार्ड।",
  "वे परिवार, जिनका कोई सदस्य सरकारी कर्मचारी हो।",
  "सरकार के पास पंजीकृत गैर–कृषि उद्यमवाले परिवार।",
  "परिवार का कोई भी सदस्य 15,000 रु० से अधिक प्रति माह कमा रहा हो।",
  "आयकर देने वाले परिवार।",
  "व्यवसाय कर देने वाले परिवार।",
  "परिवार के पास 2.5 एकड़ या इससे अधिक सिंचित भूमि है।",
  "परिवार के पास 5 एकड़ से अधिक असिंचित भूमि है।",
  "किसी अन्य केन्द्रीय / राज्य आवास योजना के तहत आवास का लाभ प्राप्त परिवार।",
  "स्थायी रूप से पलायित परिवार।",
  "परिवार के मुखिया की मृत्यु हो गयी है और कोई वैध उत्तराधिकारी नहीं है।",
  "आवास निर्माण हेतु अनिच्छुक परिवार।",
  "डाटा की दुबारा प्रविष्टी वाले नाम।",
  "परिवार का मुखिया अवयस्क है और माता–पिता जीवित हैं, तो उन्हें अलग से आवास का लाभ देय नहीं होगा।",
];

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

/** Returns true when a stored remark is empty or a non-ineligible placeholder (e.g. "योग्य"). */
export function isPlaceholderOrEligibleRemark(raw: unknown): boolean {
  const s = cleanText(raw);
  if (!s) return true;
  const norm = s.replace(/[।.]+$/g, "").trim().toLowerCase();
  return (
    norm === "योग्य" ||
    norm === "पात्र" ||
    norm === "eligible" ||
    norm === "yes" ||
    norm === "y"
  );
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

function normalizeMatchText(text: string): string {
  return text
    .replace(/[–—−]/g, "-")
    .replace(/[।.,;:()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const CRITERIA_KEYWORD_RULES: ReadonlyArray<{ index: number; test: (norm: string) => boolean }> = [
  {
    index: 1,
    test: (n) => /पक्की छत|पक्की दीवार|पक्का मकान|pucca/.test(n),
  },
  {
    index: 2,
    test: (n) => /दो या दो से अधिक कमर|दो कमर|2 कमर|two or more room|2\+ room/.test(n),
  },
  {
    index: 3,
    test: (n) =>
      (/मोटरयुक्त/.test(n) && /वाहन/.test(n)) ||
      ((/तिपहिया|चौपहिया/.test(n) && /वाहन/.test(n)) ||
        (/मोटरसाइकिल|बाइक|ऑटो|टेम्पो|चार पहिया/.test(n) && !/कृषि उपकरण/.test(n))),
  },
  {
    index: 4,
    test: (n) => /कृषि उपकरण|मशीनी तिपहिया|ट्रैक्टर|थ्रेसर/.test(n),
  },
  {
    index: 5,
    test: (n) => /50\s*000|50000|किसान क्रेडिट|kcc/.test(n),
  },
  {
    index: 6,
    test: (n) => /सरकारी कर्मचारी|सरकारी नौकरी|government employee|govt job/.test(n),
  },
  {
    index: 7,
    test: (n) => /गैर\s*-?\s*कृषि उद्यम|पंजीकृत गैर/.test(n),
  },
  {
    index: 8,
    test: (n) => /15\s*000|15000|प्रति माह कमा/.test(n),
  },
  {
    index: 9,
    test: (n) => /आयकर|income tax/.test(n),
  },
  {
    index: 10,
    test: (n) => /व्यवसाय कर|व्यापार कर|professional tax/.test(n),
  },
  {
    index: 11,
    test: (n) => /2\s*5 एकड़|सिंचित भूमि/.test(n),
  },
  {
    index: 12,
    test: (n) => /(?:^|\s)5 एकड़|असिंचित भूमि/.test(n),
  },
  {
    index: 13,
    test: (n) =>
      /पूर्व में आवास|आवास योजना का लाभ|आवास का लाभ प्राप्त|केन्द्रीय\s*\/\s*राज्य आवास|already.*awas|pmay.*benefit/.test(
        n,
      ),
  },
  {
    index: 14,
    test: (n) => /स्थायी रूप से पलायित|पलायन|पलायित|लापता|not found|migrated/.test(n),
  },
  {
    index: 15,
    test: (n) => /मुखिया की मृत्यु|मृत्यु हो गयी|वैध उत्तराधिकारी|deceased|dead/.test(n),
  },
  {
    index: 16,
    test: (n) => /अनिच्छुक|इच्छुक नहीं|unwilling|not interested/.test(n),
  },
  {
    index: 17,
    test: (n) => /दुबारा प्रविष्टी|दोबारा प्रविष्ट|डुप्लीकेट|duplicate/.test(n),
  },
  {
    index: 18,
    test: (n) => /अवयस्क|नाबालिग|माता\s*-?\s*पिता जीवित|minor/.test(n),
  },
];

/** Matches an ineligibility reason string to 1-based indices (1..18) of REMAND_INELIGIBLE_CRITERIA. */
export function resolveMatchedCriteriaIndices(reasonText: string): number[] {
  const cleaned = cleanText(reasonText);
  if (!cleaned || isPlaceholderOrEligibleRemark(cleaned)) return [];

  const norm = normalizeMatchText(cleaned);
  const matched = new Set<number>();

  REMAND_INELIGIBLE_CRITERIA.forEach((criterion, idx) => {
    const criterionNorm = normalizeMatchText(criterion);
    if (criterionNorm && norm.includes(criterionNorm)) {
      matched.add(idx + 1);
    }
  });

  for (const rule of CRITERIA_KEYWORD_RULES) {
    if (rule.test(norm)) {
      matched.add(rule.index);
    }
  }

  return Array.from(matched).sort((a, b) => a - b);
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
    String(val ?? "")
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_")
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

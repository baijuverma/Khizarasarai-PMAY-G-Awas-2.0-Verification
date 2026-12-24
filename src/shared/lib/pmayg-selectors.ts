import { DEFAULT_PANCHAYATS } from "./pmayg-constants";
import {
  createPanchayatResolver,
  formatPanchayatDisplay,
  getPanchayatCanonical,
  getPanchayatInfo,
  getSahayakForPanchayat,
  hasActualJobCard,
  isJunkOrSummaryRecord,
  matchesPreparedSearchQuery,
  normKey,
  prepareSearchQuery,
  todayFormatted,
} from "./pmayg-normalize";
import type {
  AuthSession,
  BeneficiaryRecord,
  NoKhataSubfilter,
  PanchayatInfo,
  PortalFilters,
  SahayakConfig,
  VerifiedSubfilter,
} from "./pmayg-types";

export function isSuperMasterUser(auth: AuthSession | null): boolean {
  return Boolean(auth && auth.role === "master" && auth.isSuper === true);
}

export function isMasterUser(auth: AuthSession | null): boolean {
  return Boolean(auth && auth.role === "master");
}

export function isReadOnlyUser(auth: AuthSession | null): boolean {
  return Boolean(auth && (auth.role === "public" || auth.role === "shared_mobile"));
}

export function getLoggedInSahayak(
  auth: AuthSession | null,
  sahayaks: SahayakConfig[],
): SahayakConfig | null {
  if (!auth || auth.role !== "sahayak") return null;
  return sahayaks.find((s) => s.id === auth.sahayakId) || null;
}

export function getActorName(auth: AuthSession | null, sahayaks: SahayakConfig[]): string {
  if (isSuperMasterUser(auth)) return "सुपर मास्टर";
  if (isMasterUser(auth)) return "मास्टर एडमिन";
  const sah = getLoggedInSahayak(auth, sahayaks);
  return sah ? sah.name : auth?.sahayakName || "सहायक";
}

/** Parse a priorityOrder value into a positive numeric rank; missing or invalid values sort last. */
export function parsePriorityRank(raw: string | number | null | undefined): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : Number.POSITIVE_INFINITY;
  }
  const s = raw ? raw.trim() : "";
  if (!s) return Number.POSITIVE_INFINITY;
  const direct = Number(s);
  if (Number.isFinite(direct)) {
    return direct > 0 ? direct : Number.POSITIVE_INFINITY;
  }
  const normalized = s
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/,/g, "");
  const normNum = Number(normalized);
  if (Number.isFinite(normNum)) {
    return normNum > 0 ? normNum : Number.POSITIVE_INFINITY;
  }
  const match = normalized.match(/\d+(?:\.\d+)?/);
  if (match) {
    const parsed = Number(match[0]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number.POSITIVE_INFINITY;
}

/** Sort beneficiary records in ascending Priority No. order, preserving relative order for ties/missing values. */
export function sortRecordsByPriority(records: BeneficiaryRecord[]): BeneficiaryRecord[] {
  if (records.length <= 1) return records;
  const ranked = records.map((rec, idx) => ({
    rec,
    rank: parsePriorityRank(rec.priorityOrder),
    idx,
  }));
  ranked.sort((a, b) => {
    if (a.rank !== b.rank) {
      if (!Number.isFinite(a.rank)) return 1;
      if (!Number.isFinite(b.rank)) return -1;
      return a.rank - b.rank;
    }
    return a.idx - b.idx;
  });
  return ranked.map((x) => x.rec);
}

export function getScopeRecords(
  records: BeneficiaryRecord[],
  auth: AuthSession | null,
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): BeneficiaryRecord[] {
  const resolveGp = createPanchayatResolver(masterPanchayats);
  const out: BeneficiaryRecord[] = [];
  if (auth && auth.role === "shared_mobile") {
    const allowedIds = new Set((auth.allowedIds || []).map((x) => normKey(x)));
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (
        (allowedIds.has(normKey(r.id)) || allowedIds.has(normKey(r.regNo))) &&
        !isJunkOrSummaryRecord(r)
      ) {
        out.push(r);
      }
    }
  } else {
    const loggedSah = getLoggedInSahayak(auth, sahayaks);
    const allowedGps = loggedSah
      ? new Set((loggedSah.panchayats || []).map((p) => resolveGp(p)))
      : null;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (isJunkOrSummaryRecord(r)) continue;
      if (allowedGps && !allowedGps.has(resolveGp(r.panchayat))) continue;
      out.push(r);
    }
  }
  return sortRecordsByPriority(out);
}

type JcValidatorFn = (
  r: BeneficiaryRecord,
  vMap: Record<string, string>,
  lMap: Record<string, string>,
  gps: PanchayatInfo[],
) => { valid: boolean; message: string };

const haystackCache = new WeakMap<BeneficiaryRecord, { key: string; hay: string }>();

function buildRecordHaystack(r: BeneficiaryRecord, gpHi: string, gpCode: string): string {
  const key = `${gpHi}|${gpCode}`;
  const cached = haystackCache.get(r);
  if (cached && cached.key === key) {
    return cached.hay;
  }
  const hay = `${r.name || ""} ${r.father || ""} ${r.regNo || ""} ${r.id || ""} ${r.jobCard || ""} ${r.village || ""} ${r.panchayat || ""} ${gpHi || ""} ${gpCode || ""} ${r.category || ""} ${r.mobile || ""} ${r.aadhaarNo || ""} ${r.sahayakName || ""} ${r.remarks || ""} ${r.rejectionReason || ""} ${r.holdReason || ""} ${r.eligSanctionNote || ""} ${r.khataKhesra || ""} ${r.verifiedDate || ""} ${r.drdaSentDate || ""} ${r.updatedBy || ""} ${r.dataFilledBy || ""} ${r.greenRedStatus || ""} ${r.priorityOrder || ""} ${r.status || ""}`;
  haystackCache.set(r, { key, hay });
  return hay;
}

export function getFilteredRecords(
  records: BeneficiaryRecord[],
  auth: AuthSession | null,
  sahayaks: SahayakConfig[],
  filters: PortalFilters,
  villageJobCardPrefixes: Record<string, string>,
  learnedVillagePrefixes: Record<string, string>,
  validateJcFn: JcValidatorFn,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
  excludeFilterKey: keyof PortalFilters | null = null,
): BeneficiaryRecord[] {
  const scoped = getScopeRecords(records, auth, sahayaks, masterPanchayats);
  const resolveGp = createPanchayatResolver(masterPanchayats);

  let sahAllowed: Set<string> | null = null;
  if (excludeFilterKey !== "sahayak" && filters.sahayak !== "ALL") {
    const sah = sahayaks.find((s) => s.id === filters.sahayak);
    if (sah) {
      sahAllowed = new Set((sah.panchayats || []).map((p) => resolveGp(p)));
    }
  }

  const targetGp =
    excludeFilterKey !== "panchayat" && filters.panchayat !== "ALL"
      ? resolveGp(filters.panchayat)
      : "";
  const targetVil =
    excludeFilterKey !== "village" && filters.village !== "ALL" ? normKey(filters.village) : "";
  const targetCat =
    excludeFilterKey !== "category" && filters.category !== "ALL" ? normKey(filters.category) : "";
  const targetJc =
    excludeFilterKey !== "jobCard" && filters.jobCard !== "ALL" ? filters.jobCard : "";
  const preparedSearch =
    excludeFilterKey !== "search" ? prepareSearchQuery(filters.search) : prepareSearchQuery("");

  if (!sahAllowed && !targetGp && !targetVil && !targetCat && !targetJc && preparedSearch.empty) {
    return scoped;
  }

  const gpInfoCache = new Map<string, PanchayatInfo>();
  const getCachedGpInfo = (gp: string) => {
    let info = gpInfoCache.get(gp);
    if (!info) {
      info = getPanchayatInfo(gp, masterPanchayats);
      gpInfoCache.set(gp, info);
    }
    return info;
  };

  const out: BeneficiaryRecord[] = [];
  for (let i = 0; i < scoped.length; i++) {
    const r = scoped[i];
    const gp = resolveGp(r.panchayat);

    if (sahAllowed && !sahAllowed.has(gp)) continue;
    if (targetGp && gp !== targetGp) continue;
    if (targetVil && normKey(r.village || "") !== targetVil) continue;

    if (targetCat) {
      const c = normKey(r.category || "");
      if (targetCat === "SC_ST") {
        if (c !== "SC" && c !== "ST") continue;
      } else if ((c || "UNSPECIFIED") !== targetCat) {
        continue;
      }
    }

    if (targetJc) {
      if (targetJc === "WITH_JC" && !hasActualJobCard(r.jobCard)) continue;
      if (targetJc === "WITHOUT_JC" && hasActualJobCard(r.jobCard)) continue;
      if (
        targetJc === "INVALID_JC" &&
        (!hasActualJobCard(r.jobCard) ||
          validateJcFn(r, villageJobCardPrefixes, learnedVillagePrefixes, masterPanchayats).valid)
      ) {
        continue;
      }
      if (targetJc === "STATUS_GREEN" && normKey(r.greenRedStatus) !== "GREEN") continue;
      if (targetJc === "STATUS_RED" && normKey(r.greenRedStatus) !== "RED") continue;
    }

    if (!preparedSearch.empty) {
      const info = getCachedGpInfo(gp);
      const hay = buildRecordHaystack(r, info.hi, info.code);
      if (!matchesPreparedSearchQuery(hay, preparedSearch)) continue;
    }

    out.push(r);
  }
  return out;
}

export interface FilterFacetsResult {
  filtered: BeneficiaryRecord[];
  panchayats: { total: number; items: Array<{ code: string; label: string }> };
  villages: { total: number; items: Array<{ label: string; count: number }> };
  categories: {
    total: number;
    scStTotal: number;
    showScSt: boolean;
    items: Array<{ value: string; label: string }>;
  };
  jcStats: {
    total: number;
    withJc: number;
    withoutJc: number;
    invalidJc: number;
    greenCount: number;
    redCount: number;
  };
}

export function computeFilterFacetsAndFiltered(
  scoped: BeneficiaryRecord[],
  sahayaks: SahayakConfig[],
  filters: PortalFilters,
  villageJobCardPrefixes: Record<string, string>,
  learnedVillagePrefixes: Record<string, string>,
  validateJcFn: JcValidatorFn,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): FilterFacetsResult {
  const resolveGp = createPanchayatResolver(masterPanchayats);
  let sahAllowed: Set<string> | null = null;
  if (filters.sahayak !== "ALL") {
    const sah = sahayaks.find((s) => s.id === filters.sahayak);
    if (sah) {
      sahAllowed = new Set((sah.panchayats || []).map((p) => resolveGp(p)));
    }
  }

  const targetGp = filters.panchayat !== "ALL" ? resolveGp(filters.panchayat) : "";
  const targetVil = filters.village !== "ALL" ? normKey(filters.village) : "";
  const targetCat = filters.category !== "ALL" ? normKey(filters.category) : "";
  const targetJc = filters.jobCard !== "ALL" ? filters.jobCard : "";
  const preparedSearch = prepareSearchQuery(filters.search);

  const gpInfoCache = new Map<string, PanchayatInfo>();
  const getCachedGpInfo = (gp: string) => {
    let info = gpInfoCache.get(gp);
    if (!info) {
      info = getPanchayatInfo(gp, masterPanchayats);
      gpInfoCache.set(gp, info);
    }
    return info;
  };

  const filtered: BeneficiaryRecord[] = [];
  const gpCounts = new Map<string, number>();
  let gpTotal = 0;

  const vilMap = new Map<string, { label: string; count: number }>();
  let vilTotal = 0;

  const catCounts = new Map<string, number>();
  let catTotal = 0;
  let scStTotal = 0;

  let jcTotal = 0;
  let withJc = 0;
  let withoutJc = 0;
  let invalidJc = 0;
  let greenCount = 0;
  let redCount = 0;

  for (let i = 0; i < scoped.length; i++) {
    const r = scoped[i];
    const gp = resolveGp(r.panchayat);

    if (sahAllowed && !sahAllowed.has(gp)) continue;

    if (!preparedSearch.empty) {
      const info = getCachedGpInfo(gp);
      if (!matchesPreparedSearchQuery(buildRecordHaystack(r, info.hi, info.code), preparedSearch)) {
        continue;
      }
    }

    const mGp = !targetGp || gp === targetGp;
    const vilTrimmed = String(r.village || "").trim();
    const vilNorm = normKey(vilTrimmed);
    const mVil = !targetVil || vilNorm === targetVil;

    const catNorm = normKey(r.category || "");
    const catBucket = catNorm || "UNSPECIFIED";
    const mCat = !targetCat
      ? true
      : targetCat === "SC_ST"
        ? catNorm === "SC" || catNorm === "ST"
        : catBucket === targetCat;

    const actualJc = hasActualJobCard(r.jobCard);
    const grNorm = normKey(r.greenRedStatus);
    let jcValidMemo: boolean | null = null;
    const isJcValid = () => {
      if (jcValidMemo === null) {
        jcValidMemo = !actualJc
          ? true
          : validateJcFn(r, villageJobCardPrefixes, learnedVillagePrefixes, masterPanchayats).valid;
      }
      return jcValidMemo;
    };

    let mJc = true;
    if (targetJc === "WITH_JC") mJc = actualJc;
    else if (targetJc === "WITHOUT_JC") mJc = !actualJc;
    else if (targetJc === "INVALID_JC") mJc = actualJc && !isJcValid();
    else if (targetJc === "STATUS_GREEN") mJc = grNorm === "GREEN";
    else if (targetJc === "STATUS_RED") mJc = grNorm === "RED";

    if (mVil && mCat && mJc) {
      gpTotal++;
      gpCounts.set(gp, (gpCounts.get(gp) ?? 0) + 1);
    }

    if (mGp && mCat && mJc) {
      vilTotal++;
      if (vilTrimmed) {
        const prev = vilMap.get(vilNorm);
        if (prev) prev.count += 1;
        else vilMap.set(vilNorm, { label: vilTrimmed, count: 1 });
      }
    }

    if (mGp && mVil && mJc) {
      catTotal++;
      catCounts.set(catBucket, (catCounts.get(catBucket) ?? 0) + 1);
      if (catBucket === "SC" || catBucket === "ST") scStTotal++;
    }

    if (mGp && mVil && mCat) {
      jcTotal++;
      if (actualJc) {
        withJc++;
        if (!isJcValid()) invalidJc++;
      } else {
        withoutJc++;
      }
      if (grNorm === "GREEN") greenCount++;
      else if (grNorm === "RED") redCount++;
    }

    if (mGp && mVil && mCat && mJc) {
      filtered.push(r);
    }
  }

  const ordered = ["SC", "ST", "OBC", "EBC", "GEN", "UR", "OTHERS"];
  const sortedCats = Array.from(catCounts.keys()).sort((a, b) => {
    const ia = ordered.indexOf(a);
    const ib = ordered.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return {
    filtered,
    panchayats: {
      total: gpTotal,
      items: Array.from(gpCounts.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([code, count]) => ({
          code,
          label: `${formatPanchayatDisplay(code, masterPanchayats)} (${count})`,
        })),
    },
    villages: {
      total: vilTotal,
      items: Array.from(vilMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
    },
    categories: {
      total: catTotal,
      scStTotal,
      showScSt: scStTotal > 0 || catCounts.has("SC") || catCounts.has("ST"),
      items: sortedCats.map((c) => ({
        value: c,
        label: `${c === "UNSPECIFIED" ? "कोटि दर्ज नहीं" : c} (${catCounts.get(c) ?? 0})`,
      })),
    },
    jcStats: {
      total: jcTotal,
      withJc,
      withoutJc,
      invalidJc,
      greenCount,
      redCount,
    },
  };
}

export function hasVivaraniDetails(r: BeneficiaryRecord): boolean {
  if (r.detailsFilled) return true;
  if (String(r.aadhaarNo || "").trim()) return true;
  if (
    String(r.chauhaddiNorth || "").trim() ||
    String(r.chauhaddiSouth || "").trim() ||
    String(r.chauhaddiEast || "").trim() ||
    String(r.chauhaddiWest || "").trim()
  ) {
    return true;
  }
  if (r.status === "pending" && Number(r.editCount || 0) > 0 && String(r.mobile || "").trim()) {
    return true;
  }
  return false;
}

/** Return true when Khata/Khesra contains an actual non-placeholder value. */
export function hasKhataKhesraValue(raw: string | null | undefined): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  const upper = s.toUpperCase();
  return upper !== "-" && upper !== "--" && upper !== "NA" && upper !== "N/A";
}

export function isWithoutKhataKhesra(r: BeneficiaryRecord): boolean {
  if (r.districtSanctioned || r.status !== "eligible") return false;
  return !hasKhataKhesraValue(r.khataKhesra);
}

export type BeneficiaryStageTone =
  | "emerald"
  | "purple"
  | "orange"
  | "sky"
  | "amber"
  | "rose"
  | "indigo";

export interface BeneficiaryStageInfo {
  key:
    | "sanctioned"
    | "drda"
    | "hold"
    | "eligible_no_khata"
    | "eligible"
    | "ineligible"
    | "migrated"
    | "pending";
  label: string;
  detail: string;
  tone: BeneficiaryStageTone;
  missingKhata: boolean;
  showKhataStageBanner: boolean;
}

/** Determine the current workflow stage and whether a khata-less entry stage banner should be shown. */
export function getBeneficiaryStageInfo(r: BeneficiaryRecord): BeneficiaryStageInfo {
  const missingKhata = !hasKhataKhesraValue(r.khataKhesra);
  const hasActionableOrFilledEntry =
    missingKhata &&
    (r.status === "eligible" ||
      Boolean(r.districtSanctioned) ||
      Boolean(r.sentToDrda) ||
      Boolean(r.holdFromDrda) ||
      hasVivaraniDetails(r));

  if (r.districtSanctioned) {
    return {
      key: "sanctioned",
      label: "जिला से स्वीकृत",
      detail: "",
      tone: "emerald",
      missingKhata,
      showKhataStageBanner: missingKhata,
    };
  }
  if (r.sentToDrda) {
    return {
      key: "drda",
      label: "Sent to DRDA",
      detail: r.drdaSentDate ? `प्रेषित तिथि: ${r.drdaSentDate}` : "DRDA स्तर पर लंबित",
      tone: "purple",
      missingKhata,
      showKhataStageBanner: missingKhata,
    };
  }
  if (r.holdFromDrda) {
    const detail = [r.holdDate ? `तिथि: ${r.holdDate}` : "", r.holdReason || ""]
      .filter(Boolean)
      .join(" • ");
    return {
      key: "hold",
      label: "Hold / रोका गया",
      detail,
      tone: "orange",
      missingKhata,
      showKhataStageBanner: missingKhata,
    };
  }
  if (r.status === "eligible") {
    return {
      key: missingKhata ? "eligible_no_khata" : "eligible",
      label: missingKhata
        ? "योग्य (खाता/खेसरा बाकी — DRDA/Hold में नहीं)"
        : "योग्य (सत्यापित — DRDA हेतु तैयार)",
      detail: r.verifiedDate ? `सत्यापन तिथि: ${r.verifiedDate}` : "",
      tone: missingKhata ? "sky" : "emerald",
      missingKhata,
      showKhataStageBanner: missingKhata,
    };
  }
  if (r.status === "ineligible") {
    return {
      key: "ineligible",
      label: "अयोग्य (Ineligible)",
      detail: r.verifiedDate ? `तिथि: ${r.verifiedDate}` : "",
      tone: "rose",
      missingKhata,
      showKhataStageBanner: false,
    };
  }
  if (r.status === "migrated") {
    return {
      key: "migrated",
      label: "अस्थाई पलायन (Migrated)",
      detail: r.verifiedDate ? `तिथि: ${r.verifiedDate}` : "",
      tone: "indigo",
      missingKhata,
      showKhataStageBanner: false,
    };
  }
  return {
    key: "pending",
    label: hasActionableOrFilledEntry ? "लंबित (विवरणी दर्ज — सत्यापन बाकी)" : "लंबित (Pending)",
    detail: "",
    tone: "amber",
    missingKhata,
    showKhataStageBanner: hasActionableOrFilledEntry,
  };
}

export function get8PointIssuesForRecord(r: BeneficiaryRecord): string[] {
  const checks = [
    { lbl: "Geo Tagged", val: r.geoTagged },
    { lbl: "JC Mapped", val: r.jcMappedVerified },
    { lbl: "Aadhaar Seeding", val: r.aadhaarSeeding },
    { lbl: "VBGRAMG Match", val: r.aadhaarVbgramg },
    { lbl: "Not Dup (PMAYG)", val: r.aadhaarNotDup1 },
    { lbl: "Not Dup (PMAY)", val: r.aadhaarNotDup2 },
    { lbl: "e-KYC", val: r.eKycDone },
    { lbl: "AI Valid", val: r.aiValidation },
  ];
  return checks.filter((c) => c.val && normKey(c.val) !== "YES").map((c) => `${c.lbl}: ${c.val}`);
}

export function computeTruePanchayatCategoryPriority(
  rec: BeneficiaryRecord | null | undefined,
  records: BeneficiaryRecord[],
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): string {
  if (!rec) return "";
  const gp = getPanchayatCanonical(rec.panchayat, undefined, masterPanchayats);
  const cat = normKey(rec.category || "");
  const group = records.filter(
    (r) =>
      !isJunkOrSummaryRecord(r) &&
      getPanchayatCanonical(r.panchayat, undefined, masterPanchayats) === gp &&
      normKey(r.category || "") === cat,
  );
  const idx = group.findIndex(
    (r) => r.id === rec.id || (Boolean(r.regNo) && r.regNo === rec.regNo),
  );
  return idx >= 0 ? String(idx + 1) : "";
}

export function getNextPriorityOrderForRecord(
  rec: BeneficiaryRecord | null | undefined,
  records: BeneficiaryRecord[],
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): string {
  if (!rec) return "";
  const existing = String(rec.priorityOrder || "").trim();
  if (existing && Number(existing) > 0) return existing;
  return computeTruePanchayatCategoryPriority(rec, records, masterPanchayats);
}

export interface KpiStats {
  total: number;
  pending: number;
  verified: number;
  eligible: number;
  ineligible: number;
  migrated: number;
  drda: number;
  hold: number;
  sanctioned: number;
  jcDone: number;
  pct: number;
}

export function computeKpiStats(list: BeneficiaryRecord[]): KpiStats {
  let pending = 0;
  let eligible = 0;
  let ineligible = 0;
  let migrated = 0;
  let drda = 0;
  let hold = 0;
  let sanctioned = 0;
  let jcDone = 0;

  for (const r of list) {
    if (r.status === "pending") pending++;
    else if (r.status === "eligible") eligible++;
    else if (r.status === "ineligible") ineligible++;
    else if (r.status === "migrated") migrated++;

    const isSanctioned = Boolean(r.districtSanctioned);
    const isPendingDrda = Boolean(r.sentToDrda) && !isSanctioned;
    const isActiveHold = Boolean(r.holdFromDrda) && !r.sentToDrda && !isSanctioned;

    if (isPendingDrda) drda++;
    if (isActiveHold) hold++;
    if (isSanctioned) sanctioned++;
    if (hasActualJobCard(r.jobCard)) jcDone++;
  }

  const total = list.length;
  const verified = total - pending;
  const pct = total > 0 ? Math.round((verified / total) * 100) : 0;

  return {
    total,
    pending,
    verified,
    eligible,
    ineligible,
    migrated,
    drda,
    hold,
    sanctioned,
    jcDone,
    pct,
  };
}

export interface PanchayatProgressRow {
  code: string;
  hi: string;
  sahayakName: string;
  total: number;
  pending: number;
  eligible: number;
  drda: number;
  ineligible: number;
  migrated: number;
  jcDone: number;
  vbUrl: string;
}

export interface SinglePassPortalMetrics {
  kpi: KpiStats & { nonDrdaEligible: number };
  tabCounts: {
    total: number;
    pending: number;
    verified: number;
    noKhata: number;
    hold: number;
    drda: number;
    sanctioned: number;
  };
  newExportCounts: {
    newSanction: number;
    newRejection: number;
  };
  panchayatRows: PanchayatProgressRow[];
  buckets: {
    pendingList: BeneficiaryRecord[];
    verifiedAll: BeneficiaryRecord[];
    noKhataList: BeneficiaryRecord[];
    holdList: BeneficiaryRecord[];
    drdaList: BeneficiaryRecord[];
    sanctionedList: BeneficiaryRecord[];
  };
  verifiedSubCounts: {
    all: number;
    eligible: number;
    todayEligible: number;
    ineligible: number;
    todayIneligible: number;
    migrated: number;
  };
  noKhataSubCounts: {
    all: number;
    eligible: number;
    holdDrda: number;
    sanctionedNoKhata: number;
  };
}

export function computeSinglePassPortalMetrics(
  list: BeneficiaryRecord[],
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[],
  vbUrlResolver: (gp: string, jcHint?: string) => string,
): SinglePassPortalMetrics {
  const resolveGp = createPanchayatResolver(masterPanchayats);
  const todayStr = todayFormatted();

  let pending = 0;
  let eligible = 0;
  let nonDrdaEligible = 0;
  let ineligible = 0;
  let migrated = 0;
  let drda = 0;
  let hold = 0;
  let sanctioned = 0;
  let jcDone = 0;

  let tabPending = 0;
  let tabVerified = 0;
  let tabNoKhata = 0;
  let tabHold = 0;
  let tabDrda = 0;
  let tabSanctioned = 0;

  let newSanction = 0;
  let newRejection = 0;

  let vEligible = 0;
  let vTodayEligible = 0;
  let vIneligible = 0;
  let vTodayIneligible = 0;
  let vMigrated = 0;

  let nkEligible = 0;
  let nkHoldDrda = 0;
  let sanctionedNoKhata = 0;

  const pendingList: BeneficiaryRecord[] = [];
  const verifiedAll: BeneficiaryRecord[] = [];
  const noKhataList: BeneficiaryRecord[] = [];
  const holdList: BeneficiaryRecord[] = [];
  const drdaList: BeneficiaryRecord[] = [];
  const sanctionedList: BeneficiaryRecord[] = [];

  const gpAggMap = new Map<
    string,
    {
      total: number;
      pending: number;
      eligible: number;
      drda: number;
      ineligible: number;
      migrated: number;
      jcDone: number;
      firstJc: string;
    }
  >();

  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const hasJc = hasActualJobCard(r.jobCard);
    const hasKhata = hasKhataKhesraValue(r.khataKhesra);
    const isSanctioned = Boolean(r.districtSanctioned);
    const isSentDrdaFlag = Boolean(r.sentToDrda);
    const isPendingDrda = isSentDrdaFlag && !isSanctioned;
    const isActiveHold = Boolean(r.holdFromDrda) && !isSentDrdaFlag && !isSanctioned;
    const isEligibleMissingKhata =
      !isSanctioned && !isPendingDrda && !isActiveHold && r.status === "eligible" && !hasKhata;

    if (r.status === "pending") {
      pending++;
    } else if (r.status === "eligible") {
      eligible++;
      if (!isPendingDrda && !isActiveHold && !isSanctioned && hasKhata) nonDrdaEligible++;
      if (!r.sanctionExported) newSanction++;
    } else if (r.status === "ineligible") {
      ineligible++;
      if (!r.rejectionExported) newRejection++;
    } else if (r.status === "migrated") {
      migrated++;
    }

    if (isPendingDrda) drda++;
    if (isActiveHold) hold++;
    if (isSanctioned) {
      sanctioned++;
      tabSanctioned++;
      sanctionedList.push(r);
      if (!hasKhata) sanctionedNoKhata++;
    }
    if (hasJc) jcDone++;
    if (isWithoutKhataKhesra(r)) {
      tabNoKhata++;
      noKhataList.push(r);
      if (isPendingDrda || isActiveHold) nkHoldDrda++;
      else nkEligible++;
    }

    if (isSanctioned) {
      // Already grouped under District Sanctioned (excluded from Sent to DRDA and other active buckets)
    } else if (isPendingDrda) {
      tabDrda++;
      drdaList.push(r);
    } else if (isActiveHold) {
      tabHold++;
      holdList.push(r);
    } else if (r.status === "pending") {
      tabPending++;
      pendingList.push(r);
    } else if (isEligibleMissingKhata) {
      // Eligible without Khata/Khesra stays out of योग्य / सत्यापित सूची and lives in बिना खाता/खेसरा के
    } else {
      tabVerified++;
      verifiedAll.push(r);
      if (r.status === "eligible") {
        vEligible++;
        if (r.verifiedDate === todayStr) vTodayEligible++;
      } else if (r.status === "ineligible") {
        vIneligible++;
        if (r.verifiedDate === todayStr) vTodayIneligible++;
      } else if (r.status === "migrated") {
        vMigrated++;
      }
    }

    const gp = resolveGp(r.panchayat);
    let agg = gpAggMap.get(gp);
    if (!agg) {
      agg = {
        total: 0,
        pending: 0,
        eligible: 0,
        drda: 0,
        ineligible: 0,
        migrated: 0,
        jcDone: 0,
        firstJc: "",
      };
      gpAggMap.set(gp, agg);
    }
    agg.total++;
    if (r.status === "pending") agg.pending++;
    else if (r.status === "eligible") agg.eligible++;
    else if (r.status === "ineligible") agg.ineligible++;
    else if (r.status === "migrated") agg.migrated++;
    if (isPendingDrda) agg.drda++;
    if (hasJc) {
      agg.jcDone++;
      if (!agg.firstJc) agg.firstJc = r.jobCard;
    }
  }

  const total = list.length;
  const verified = total - pending;
  const pct = total > 0 ? Math.round((verified / total) * 100) : 0;

  const panchayatRows: PanchayatProgressRow[] = [];
  for (const [gp, agg] of gpAggMap.entries()) {
    const info = getPanchayatInfo(gp, masterPanchayats);
    const sah = getSahayakForPanchayat(gp, sahayaks, masterPanchayats);
    panchayatRows.push({
      code: info.code || gp,
      hi: info.hi || "",
      sahayakName: sah ? sah.name : "—",
      total: agg.total,
      pending: agg.pending,
      eligible: agg.eligible,
      drda: agg.drda,
      ineligible: agg.ineligible,
      migrated: agg.migrated,
      jcDone: agg.jcDone,
      vbUrl: vbUrlResolver(gp, agg.firstJc),
    });
  }
  panchayatRows.sort((a, b) => a.code.localeCompare(b.code));

  return {
    kpi: {
      total,
      pending,
      verified,
      eligible,
      nonDrdaEligible,
      ineligible,
      migrated,
      drda,
      hold,
      sanctioned,
      jcDone,
      pct,
    },
    tabCounts: {
      total,
      pending: tabPending,
      verified: tabVerified,
      noKhata: tabNoKhata,
      hold: tabHold,
      drda: tabDrda,
      sanctioned: tabSanctioned,
    },
    newExportCounts: {
      newSanction,
      newRejection,
    },
    panchayatRows,
    buckets: {
      pendingList,
      verifiedAll,
      noKhataList,
      holdList,
      drdaList,
      sanctionedList,
    },
    verifiedSubCounts: {
      all: verifiedAll.length,
      eligible: vEligible,
      todayEligible: vTodayEligible,
      ineligible: vIneligible,
      todayIneligible: vTodayIneligible,
      migrated: vMigrated,
    },
    noKhataSubCounts: {
      all: noKhataList.length,
      eligible: nkEligible,
      holdDrda: nkHoldDrda,
      sanctionedNoKhata,
    },
  };
}

export function computePanchayatProgressRows(
  list: BeneficiaryRecord[],
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[],
  vbUrlResolver: (gp: string, jcHint?: string) => string,
): PanchayatProgressRow[] {
  return computeSinglePassPortalMetrics(list, sahayaks, masterPanchayats, vbUrlResolver)
    .panchayatRows;
}

export function filterNoKhataBySubfilter(
  noKhataList: BeneficiaryRecord[],
  subfilter: NoKhataSubfilter,
  sanctionedList: BeneficiaryRecord[] = [],
): BeneficiaryRecord[] {
  switch (subfilter) {
    case "eligible":
      return noKhataList.filter(
        (r) => r.status === "eligible" && !r.sentToDrda && !r.holdFromDrda && !r.districtSanctioned,
      );
    case "hold_drda":
      return noKhataList.filter(
        (r) => (Boolean(r.sentToDrda) || Boolean(r.holdFromDrda)) && !r.districtSanctioned,
      );
    case "sanctioned_no_khata":
      return sanctionedList.filter((r) => !hasKhataKhesraValue(r.khataKhesra));
    case "all":
    default:
      return noKhataList;
  }
}

export function filterVerifiedBySubfilter(
  verifiedAll: BeneficiaryRecord[],
  subfilter: VerifiedSubfilter,
): BeneficiaryRecord[] {
  const today = todayFormatted();
  switch (subfilter) {
    case "eligible":
      return verifiedAll.filter(
        (r) => r.status === "eligible" && !r.sentToDrda && !r.holdFromDrda && !r.districtSanctioned,
      );
    case "today_eligible":
      return verifiedAll.filter((r) => r.status === "eligible" && r.verifiedDate === today);
    case "ineligible":
      return verifiedAll.filter((r) => r.status === "ineligible");
    case "today_ineligible":
      return verifiedAll.filter((r) => r.status === "ineligible" && r.verifiedDate === today);
    case "migrated":
      return verifiedAll.filter((r) => r.status === "migrated");
    case "all":
    default:
      return verifiedAll;
  }
}

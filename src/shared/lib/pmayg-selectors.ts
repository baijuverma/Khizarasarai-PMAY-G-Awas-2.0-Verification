import { DEFAULT_PANCHAYATS } from "./pmayg-constants";
import {
  getPanchayatCanonical,
  getPanchayatInfo,
  getSahayakForPanchayat,
  hasActualJobCard,
  isJunkOrSummaryRecord,
  matchesSearchQuery,
  normKey,
  todayFormatted,
} from "./pmayg-normalize";
import type {
  AuthSession,
  BeneficiaryRecord,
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
  return sah ? sah.name : "सहायक";
}

export function getScopeRecords(
  records: BeneficiaryRecord[],
  auth: AuthSession | null,
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): BeneficiaryRecord[] {
  if (auth && auth.role === "shared_mobile") {
    const allowedIds = new Set((auth.allowedIds || []).map((x) => normKey(x)));
    return records.filter(
      (r) => (allowedIds.has(normKey(r.id)) || allowedIds.has(normKey(r.regNo))) && !isJunkOrSummaryRecord(r),
    );
  }
  const loggedSah = getLoggedInSahayak(auth, sahayaks);
  if (loggedSah) {
    const allowed = new Set(
      (loggedSah.panchayats || []).map((p) => getPanchayatCanonical(p, undefined, masterPanchayats)),
    );
    return records.filter(
      (r) =>
        allowed.has(getPanchayatCanonical(r.panchayat, undefined, masterPanchayats)) &&
        !isJunkOrSummaryRecord(r),
    );
  }
  return records.filter((r) => !isJunkOrSummaryRecord(r));
}

export function getFilteredRecords(
  records: BeneficiaryRecord[],
  auth: AuthSession | null,
  sahayaks: SahayakConfig[],
  filters: PortalFilters,
  villageJobCardPrefixes: Record<string, string>,
  learnedVillagePrefixes: Record<string, string>,
  validateJcFn: (
    r: BeneficiaryRecord,
    vMap: Record<string, string>,
    lMap: Record<string, string>,
    gps: PanchayatInfo[],
  ) => { valid: boolean; message: string },
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
  excludeFilterKey: keyof PortalFilters | null = null,
): BeneficiaryRecord[] {
  let list = getScopeRecords(records, auth, sahayaks, masterPanchayats);

  if (excludeFilterKey !== "sahayak" && filters.sahayak !== "ALL") {
    const sah = sahayaks.find((s) => s.id === filters.sahayak);
    if (sah) {
      const allowed = new Set(
        (sah.panchayats || []).map((p) => getPanchayatCanonical(p, undefined, masterPanchayats)),
      );
      list = list.filter((r) =>
        allowed.has(getPanchayatCanonical(r.panchayat, undefined, masterPanchayats)),
      );
    }
  }

  if (excludeFilterKey !== "panchayat" && filters.panchayat !== "ALL") {
    const targetGp = getPanchayatCanonical(filters.panchayat, undefined, masterPanchayats);
    list = list.filter(
      (r) => getPanchayatCanonical(r.panchayat, undefined, masterPanchayats) === targetGp,
    );
  }

  if (excludeFilterKey !== "village" && filters.village !== "ALL") {
    const targetVil = normKey(filters.village);
    list = list.filter((r) => normKey(r.village || "") === targetVil);
  }

  if (excludeFilterKey !== "category" && filters.category !== "ALL") {
    const targetCat = normKey(filters.category);
    if (targetCat === "SC_ST") {
      list = list.filter((r) => {
        const c = normKey(r.category || "");
        return c === "SC" || c === "ST";
      });
    } else {
      list = list.filter((r) => (normKey(r.category || "") || "UNSPECIFIED") === targetCat);
    }
  }

  if (excludeFilterKey !== "jobCard" && filters.jobCard !== "ALL") {
    if (filters.jobCard === "WITH_JC") {
      list = list.filter((r) => hasActualJobCard(r.jobCard));
    } else if (filters.jobCard === "WITHOUT_JC") {
      list = list.filter((r) => !hasActualJobCard(r.jobCard));
    } else if (filters.jobCard === "INVALID_JC") {
      list = list.filter(
        (r) =>
          hasActualJobCard(r.jobCard) &&
          !validateJcFn(r, villageJobCardPrefixes, learnedVillagePrefixes, masterPanchayats).valid,
      );
    } else if (filters.jobCard === "STATUS_GREEN") {
      list = list.filter((r) => normKey(r.greenRedStatus) === "GREEN");
    } else if (filters.jobCard === "STATUS_RED") {
      list = list.filter((r) => normKey(r.greenRedStatus) === "RED");
    }
  }

  const q = normKey(filters.search);
  if (excludeFilterKey !== "search" && q) {
    list = list.filter((r) => {
      const gpInfo = getPanchayatInfo(r.panchayat, masterPanchayats);
      const hay = [
        r.name,
        r.father,
        r.regNo,
        r.id,
        r.jobCard,
        r.village,
        r.panchayat,
        gpInfo?.hi,
        gpInfo?.code,
        r.category,
        r.mobile,
        r.aadhaarNo,
        r.sahayakName,
        r.remarks,
        r.rejectionReason,
        r.holdReason,
        r.eligSanctionNote,
        r.khataKhesra,
        r.verifiedDate,
        r.drdaSentDate,
        r.updatedBy,
        r.greenRedStatus,
        r.priorityOrder,
        r.status,
      ]
        .filter(Boolean)
        .join(" ");
      return matchesSearchQuery(hay, filters.search);
    });
  }

  return list;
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
  const idx = group.findIndex((r) => r.id === rec.id || (Boolean(r.regNo) && r.regNo === rec.regNo));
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

    if (r.sentToDrda) drda++;
    if (r.holdFromDrda && !r.sentToDrda) hold++;
    if (r.districtSanctioned) sanctioned++;
    if (hasActualJobCard(r.jobCard)) jcDone++;
  }

  const total = list.length;
  const verified = total - pending;
  const pct = total > 0 ? Math.round((verified / total) * 100) : 0;

  return { total, pending, verified, eligible, ineligible, migrated, drda, hold, sanctioned, jcDone, pct };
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

export function computePanchayatProgressRows(
  list: BeneficiaryRecord[],
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[],
  vbUrlResolver: (gp: string, jcHint?: string) => string,
): PanchayatProgressRow[] {
  const byGp = new Map<string, BeneficiaryRecord[]>();
  for (const r of list) {
    const gp = getPanchayatCanonical(r.panchayat, undefined, masterPanchayats);
    const arr = byGp.get(gp);
    if (arr) arr.push(r);
    else byGp.set(gp, [r]);
  }

  const rows: PanchayatProgressRow[] = [];
  for (const [gp, items] of byGp.entries()) {
    const info = getPanchayatInfo(gp, masterPanchayats);
    const sah = getSahayakForPanchayat(gp, sahayaks, masterPanchayats);
    const stats = computeKpiStats(items);
    rows.push({
      code: info.code || gp,
      hi: info.hi || "",
      sahayakName: sah ? sah.name : "—",
      total: stats.total,
      pending: stats.pending,
      eligible: stats.eligible,
      drda: stats.drda,
      ineligible: stats.ineligible,
      migrated: stats.migrated,
      jcDone: stats.jcDone,
      vbUrl: vbUrlResolver(gp, items.find((x) => hasActualJobCard(x.jobCard))?.jobCard ?? ""),
    });
  }

  rows.sort((a, b) => a.code.localeCompare(b.code));
  return rows;
}

export function filterVerifiedBySubfilter(
  verifiedAll: BeneficiaryRecord[],
  subfilter: VerifiedSubfilter,
): BeneficiaryRecord[] {
  const today = todayFormatted();
  switch (subfilter) {
    case "eligible":
      return verifiedAll.filter((r) => r.status === "eligible" && !r.sentToDrda && !r.holdFromDrda);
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

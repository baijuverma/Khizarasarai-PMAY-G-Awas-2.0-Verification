import { getStatusHindi, hasActualJobCard } from "./pmayg-normalize";
import { hasKhataKhesraValue } from "./pmayg-selectors";
import type { ActivityLogEntry, BeneficiaryRecord } from "./pmayg-types";

const MAX_ACTIVITY_LOG_ENTRIES = 50;

const DATA_FILL_ACTION_RE =
  /डेटा फिल|डेटा अपडेट|खाता\/खेसरा|जॉब कार्ड|Excel से डेटा अपडेट|पूर्व अपडेट/;

export function formatDateAndTimeStamp(dateStr?: string, timeStr?: string): string {
  const d = String(dateStr ?? "").trim();
  const t = String(timeStr ?? "").trim();
  if (d && t) return `${d} ${t}`;
  return d || t || "समय दर्ज नहीं";
}

export function getFilledDataLabels(rec: Partial<BeneficiaryRecord>): string[] {
  const labels: string[] = [];
  if (String(rec.aadhaarNo || "").trim()) labels.push("आधार");
  if (String(rec.mobile || "").trim()) labels.push("मोबाइल");
  if (hasKhataKhesraValue(rec.khataKhesra)) labels.push("खाता/खेसरा");
  if (
    String(rec.chauhaddiNorth || "").trim() ||
    String(rec.chauhaddiSouth || "").trim() ||
    String(rec.chauhaddiEast || "").trim() ||
    String(rec.chauhaddiWest || "").trim()
  ) {
    labels.push("चौहद्दी");
  }
  if (hasActualJobCard(rec.jobCard)) labels.push("जॉब कार्ड");
  return labels;
}

export interface LegacyActivityBuildResult {
  entries: ActivityLogEntry[];
  inferredFilledBy?: string;
  inferredFilledAt?: string;
}

export function buildLegacyActivityLogs(rec: BeneficiaryRecord): LegacyActivityBuildResult {
  const existing = Array.isArray(rec.activityLog) ? rec.activityLog : [];
  const hasDataFillLog = existing.some((l) => DATA_FILL_ACTION_RE.test(l.action));
  const hasVerifyStatusLog = existing.some((l) =>
    /योग्य|अयोग्य|पलायन|लंबित|सत्यापित/.test(l.action),
  );
  const hasDrdaLog = existing.some((l) => /DRDA/i.test(l.action));
  const hasHoldLog = existing.some((l) => /Hold/i.test(l.action));
  const sanctionLog = existing.find((l) => /जिला स्वीकृत|जिला स्वीकृति/.test(l.action));

  const sanctionParts = sanctionLog?.at ? sanctionLog.at.trim().split(/\s+/) : [];
  const sanctionDate = sanctionParts[0] || "";
  const sanctionTime = sanctionParts.slice(1).join(" ");

  const overwrittenBySanction = Boolean(
    sanctionLog &&
      (!rec.updatedBy ||
        (rec.updatedBy === sanctionLog.by &&
          (!rec.updatedTime || rec.updatedTime === sanctionTime))),
  );

  const filledLabels = getFilledDataLabels(rec);
  const hasUserFilledFields = Boolean(
    rec.detailsFilled ||
      String(rec.aadhaarNo || "").trim() ||
      hasKhataKhesraValue(rec.khataKhesra) ||
      String(rec.chauhaddiNorth || "").trim() ||
      String(rec.chauhaddiSouth || "").trim() ||
      String(rec.chauhaddiEast || "").trim() ||
      String(rec.chauhaddiWest || "").trim(),
  );

  const hasLegacyTimestampOrActor = Boolean(
    rec.updatedBy || rec.verifiedDate || rec.updatedTime,
  );

  const entries: ActivityLogEntry[] = [];
  let inferredFilledBy: string | undefined;
  let inferredFilledAt: string | undefined;

  if (!hasDataFillLog) {
    if (rec.dataFilledBy || rec.dataFilledAt) {
      const by = rec.dataFilledBy || "पोर्टल रिकॉर्ड";
      const at = rec.dataFilledAt || "समय दर्ज नहीं";
      entries.push({
        by,
        at,
        action: filledLabels.length > 0 ? `डेटा फिल (${filledLabels.join(", ")})` : "डेटा फिल",
      });
      inferredFilledBy = by;
      inferredFilledAt = at;
    } else if (
      hasLegacyTimestampOrActor &&
      !overwrittenBySanction &&
      (filledLabels.length > 0 || rec.detailsFilled || !hasVerifyStatusLog)
    ) {
      const by = rec.updatedBy || "पोर्टल रिकॉर्ड";
      const at = formatDateAndTimeStamp(rec.verifiedDate, rec.updatedTime);
      let action = "डेटा अपडेट";
      if (filledLabels.length > 0 && rec.status !== "pending" && !hasVerifyStatusLog) {
        action = `डेटा फिल व ${getStatusHindi(rec.status)} (${filledLabels.join(", ")})`;
      } else if (filledLabels.length > 0) {
        action = `डेटा फिल (${filledLabels.join(", ")})`;
      } else if (rec.status !== "pending" && !hasVerifyStatusLog) {
        action = `स्थिति अपडेट: ${getStatusHindi(rec.status)}`;
      } else if (rec.detailsFilled) {
        action = "डेटा फिल";
      }
      entries.push({ by, at, action });
      if (filledLabels.length > 0 || rec.detailsFilled) {
        inferredFilledBy = by;
        inferredFilledAt = at;
      }
    } else if (
      overwrittenBySanction &&
      (hasUserFilledFields || (rec.verifiedDate && rec.verifiedDate !== sanctionDate))
    ) {
      const by = "पूर्व अपडेट (लॉग से पहले)";
      const at = rec.verifiedDate || "तिथि दर्ज नहीं";
      entries.push({
        by,
        at,
        action:
          filledLabels.length > 0
            ? `डेटा फिल (${filledLabels.join(", ")})`
            : "सत्यापन / डेटा अपडेट",
      });
      inferredFilledBy = by;
      inferredFilledAt = at;
    }
  }

  if (!hasHoldLog && rec.holdFromDrda && rec.holdDate) {
    entries.push({
      by: rec.updatedBy && !overwrittenBySanction ? rec.updatedBy : "पोर्टल रिकॉर्ड",
      at: rec.holdDate,
      action: rec.holdReason
        ? `Hold सूची में रखा गया (${rec.holdReason})`
        : "Hold सूची में रखा गया",
    });
  }

  if (!hasDrdaLog && rec.sentToDrda && (rec.drdaSentBy || rec.drdaSentDate)) {
    entries.push({
      by: rec.drdaSentBy || "पोर्टल रिकॉर्ड",
      at: rec.drdaSentDate || "तिथि दर्ज नहीं",
      action: "Sent to DRDA भेजा गया",
    });
  }

  return { entries, inferredFilledBy, inferredFilledAt };
}

export function getDisplayActivityHistory(rec: BeneficiaryRecord): ActivityLogEntry[] {
  const existing = Array.isArray(rec.activityLog) ? rec.activityLog : [];
  const { entries: legacyEntries } = buildLegacyActivityLogs(rec);
  if (legacyEntries.length === 0) return existing;
  return [...legacyEntries, ...existing];
}

export function getDataFillSummary(
  rec: BeneficiaryRecord,
  displayEntries?: ActivityLogEntry[],
): { by: string; at: string } | null {
  if (rec.dataFilledBy) {
    return {
      by: rec.dataFilledBy,
      at: rec.dataFilledAt || "समय दर्ज नहीं",
    };
  }
  const entries = displayEntries ?? getDisplayActivityHistory(rec);
  for (let i = entries.length - 1; i >= 0; i--) {
    if (DATA_FILL_ACTION_RE.test(entries[i].action)) {
      return {
        by: entries[i].by,
        at: entries[i].at,
      };
    }
  }
  return null;
}

export function appendRecordActivity(
  rec: BeneficiaryRecord,
  entry: ActivityLogEntry,
  options?: { markDataFilled?: boolean; preserveLegacy?: boolean },
): BeneficiaryRecord {
  const existing = Array.isArray(rec.activityLog)
    ? rec.activityLog.map((item) => ({ ...item }))
    : [];
  let nextDataFilledBy = rec.dataFilledBy || "";
  let nextDataFilledAt = rec.dataFilledAt || "";

  let logs = existing;
  if (options?.preserveLegacy !== false) {
    const legacy = buildLegacyActivityLogs(rec);
    if (legacy.entries.length > 0) {
      logs = [...legacy.entries, ...logs];
    }
    if (
      !nextDataFilledBy &&
      legacy.inferredFilledBy &&
      legacy.inferredFilledBy !== "पूर्व अपडेट (लॉग से पहले)"
    ) {
      nextDataFilledBy = legacy.inferredFilledBy;
      nextDataFilledAt = legacy.inferredFilledAt || "";
    }
  }

  if (entry.action) {
    logs.push({
      by: entry.by,
      at: entry.at,
      action: entry.action,
    });
  }

  if (logs.length > MAX_ACTIVITY_LOG_ENTRIES) {
    logs = logs.slice(-MAX_ACTIVITY_LOG_ENTRIES);
  }

  if (options?.markDataFilled) {
    nextDataFilledBy = entry.by;
    nextDataFilledAt = entry.at;
  }

  return {
    ...rec,
    activityLog: logs,
    dataFilledBy: nextDataFilledBy,
    dataFilledAt: nextDataFilledAt,
  };
}

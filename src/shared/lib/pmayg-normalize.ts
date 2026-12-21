import {
  DEFAULT_PANCHAYATS,
  DEFAULT_VILLAGE_JC_PREFIXES,
  PANCHAYAT_ALIAS_MAP,
  VBGRAMG_PORTAL_URL,
  VBGRAMG_REGISTER_BASE,
} from "./pmayg-constants";
import type {
  ActivityLogEntry,
  BeneficiaryRecord,
  DuplicateAnalysis,
  DuplicateRemovalItem,
  JobCardDirectoryEntry,
  PanchayatInfo,
  SahayakConfig,
  VerificationStatus,
} from "./pmayg-types";

export function esc(str: unknown): string {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normKey(str: unknown): string {
  return String(str == null ? "" : str)
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

const DEV_TO_ROM: Array<[string, string]> = [
  ["क्ष", "ksh"],
  ["त्र", "tr"],
  ["ज्ञ", "gy"],
  ["श्र", "shr"],
  ["ख", "kh"],
  ["घ", "gh"],
  ["छ", "chh"],
  ["झ", "jh"],
  ["ठ", "th"],
  ["ढ", "dh"],
  ["थ", "th"],
  ["ध", "dh"],
  ["फ", "ph"],
  ["भ", "bh"],
  ["श", "sh"],
  ["ष", "sh"],
  ["क", "k"],
  ["ग", "g"],
  ["च", "ch"],
  ["ज", "j"],
  ["ट", "t"],
  ["ड", "d"],
  ["ण", "n"],
  ["त", "t"],
  ["द", "d"],
  ["न", "n"],
  ["प", "p"],
  ["ब", "b"],
  ["म", "m"],
  ["य", "y"],
  ["र", "r"],
  ["ल", "l"],
  ["व", "v"],
  ["स", "s"],
  ["ह", "h"],
  ["ा", "a"],
  ["ि", "i"],
  ["ी", "i"],
  ["ु", "u"],
  ["ू", "u"],
  ["े", "e"],
  ["ै", "ai"],
  ["ो", "o"],
  ["ौ", "au"],
  ["ं", "n"],
  ["ँ", "n"],
  ["ः", "h"],
  ["ृ", "ri"],
  ["्", ""],
  ["अ", "a"],
  ["आ", "aa"],
  ["इ", "i"],
  ["ई", "ee"],
  ["उ", "u"],
  ["ऊ", "oo"],
  ["ए", "e"],
  ["ऐ", "ai"],
  ["ओ", "o"],
  ["औ", "au"],
];

const DEV_TO_ROM_MAP = new Map<string, string>(DEV_TO_ROM);
const DEV_TO_ROM_RE = new RegExp(DEV_TO_ROM.map(([dv]) => dv).join("|"), "g");
const HAS_DEVANAGARI_RE = /[\u0900-\u097f]/;

export function phoneticNormalize(str: unknown): string {
  let s = String(str == null ? "" : str)
    .trim()
    .toLowerCase();
  if (!s) return "";
  if (HAS_DEVANAGARI_RE.test(s)) {
    s = s.replace(DEV_TO_ROM_RE, (m) => DEV_TO_ROM_MAP.get(m) ?? m);
  }
  return s
    .replace(
      /kumari|kumar|devi|mandal|manjhi|prasad|yadav|paswan|ram|das|singh|sharma|dubey|dube/g,
      "",
    )
    .replace(/ph/g, "f")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTitles(val: unknown): string {
  return String(val == null ? "" : val)
    .toLowerCase()
    .replace(
      /\b(shri|sri|smt|mt|mr|mrs|ms|late|sw|स्व|श्री|श्रीमती|कुमार|कुमारी|देवी|प्रसाद|राम|मांझी|यादव|पासवान|दास|सिंह|शर्मा|दुबे|मिश्रा|ठाकुर)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function toCompactSearch(val: unknown): string {
  return String(val == null ? "" : val)
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]/g, "");
}

export interface PreparedSearchQuery {
  empty: boolean;
  qNorm: string;
  qCompact: string;
  qPhon: string;
  qNoTitle: string;
  qPhonNoTitle: string;
  tokens: Array<{
    tok: string;
    tCompact: string;
    tPhon: string;
    tPhonClean: string;
  }>;
}

export function prepareSearchQuery(queryStr: unknown): PreparedSearchQuery {
  const qRaw = String(queryStr == null ? "" : queryStr).trim();
  const qNorm = normKey(qRaw);
  if (!qNorm) {
    return {
      empty: true,
      qNorm: "",
      qCompact: "",
      qPhon: "",
      qNoTitle: "",
      qPhonNoTitle: "",
      tokens: [],
    };
  }
  const qNoTitleRaw = stripTitles(qRaw);
  const rawTokens = qNorm.split(" ").filter(Boolean);
  return {
    empty: false,
    qNorm,
    qCompact: toCompactSearch(qRaw),
    qPhon: phoneticNormalize(qRaw),
    qNoTitle: normKey(qNoTitleRaw),
    qPhonNoTitle: phoneticNormalize(qNoTitleRaw),
    tokens: rawTokens.map((tok) => ({
      tok,
      tCompact: toCompactSearch(tok),
      tPhon: phoneticNormalize(tok),
      tPhonClean: phoneticNormalize(stripTitles(tok)),
    })),
  };
}

interface CachedHaystack {
  hNorm: string;
  hCompact?: string;
  hPhon?: string;
  hNoTitleRaw?: string;
  hNoTitle?: string;
  hPhonNoTitle?: string;
}

const HAYSTACK_CACHE_LIMIT = 8000;
const haystackCache = new Map<string, CachedHaystack>();

function getCachedHaystack(raw: string): CachedHaystack {
  let entry = haystackCache.get(raw);
  if (entry) return entry;
  if (haystackCache.size >= HAYSTACK_CACHE_LIMIT) {
    haystackCache.clear();
  }
  entry = { hNorm: normKey(raw) };
  haystackCache.set(raw, entry);
  return entry;
}

export function matchesPreparedSearchQuery(haystackStr: unknown, pq: PreparedSearchQuery): boolean {
  if (pq.empty) return true;
  const raw = String(haystackStr == null ? "" : haystackStr);
  if (!raw) return false;

  const entry = getCachedHaystack(raw);
  const hNorm = entry.hNorm;
  if (hNorm.includes(pq.qNorm)) return true;

  const hCompact = (entry.hCompact ??= toCompactSearch(raw));
  if (pq.qCompact && hCompact && hCompact.includes(pq.qCompact)) return true;

  const hPhon = (entry.hPhon ??= phoneticNormalize(raw));
  if (pq.qPhon && hPhon && hPhon.includes(pq.qPhon)) return true;

  const hNoTitleRaw = (entry.hNoTitleRaw ??= stripTitles(raw));
  const hNoTitle = (entry.hNoTitle ??= normKey(hNoTitleRaw));
  if (pq.qNoTitle && hNoTitle.includes(pq.qNoTitle)) return true;

  const hPhonNoTitle = (entry.hPhonNoTitle ??= phoneticNormalize(hNoTitleRaw));
  if (pq.qPhonNoTitle && hPhonNoTitle && hPhonNoTitle.includes(pq.qPhonNoTitle)) return true;

  if (pq.tokens.length > 0) {
    return pq.tokens.every((t) => {
      if (hNorm.includes(t.tok) || hNoTitle.includes(t.tok)) return true;
      if (t.tCompact && hCompact && hCompact.includes(t.tCompact)) return true;
      return Boolean(
        (t.tPhon && hPhon && hPhon.includes(t.tPhon)) ||
        (t.tPhon && hPhonNoTitle && hPhonNoTitle.includes(t.tPhon)) ||
        (t.tPhonClean && hPhon && hPhon.includes(t.tPhonClean)) ||
        (t.tPhonClean && hPhonNoTitle && hPhonNoTitle.includes(t.tPhonClean)),
      );
    });
  }
  return false;
}

export function matchesSearchQuery(haystackStr: unknown, queryStr: unknown): boolean {
  const pq = prepareSearchQuery(queryStr);
  return matchesPreparedSearchQuery(haystackStr, pq);
}

export function normVillageKey(gp: string, vil: string): string {
  return `${normKey(gp)}|${normKey(vil)}`;
}

export function todayFormatted(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function nowTimeFormatted(): string {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function nowStamp(): string {
  return `${todayFormatted()} ${nowTimeFormatted()}`;
}

export function copyTextSafe(text: string): boolean {
  try {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, 99999);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function buildLowerFieldMap(obj: Record<string, unknown>): Record<string, unknown> {
  const lowerMap: Record<string, unknown> = {};
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    lowerMap[k.toLowerCase().replace(/[\s_.\-/()]+/g, "")] = obj[k];
  }
  return lowerMap;
}

export function extractFirstField(
  obj: Record<string, unknown>,
  candidates: string[],
  prebuiltLowerMap?: Record<string, unknown> | null,
): string {
  if (!obj || typeof obj !== "object") return "";
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    const direct = obj[key];
    if (direct != null) {
      const s = String(direct).trim();
      if (s !== "") return s;
    }
  }
  const lowerMap = prebuiltLowerMap ?? buildLowerFieldMap(obj);
  for (let i = 0; i < candidates.length; i++) {
    const normC = candidates[i].toLowerCase().replace(/[\s_.\-/()]+/g, "");
    const val = lowerMap[normC];
    if (val != null) {
      const s = String(val).trim();
      if (s !== "") return s;
    }
  }
  return "";
}

export function normalizeStatusValue(raw: unknown): VerificationStatus {
  const s = normKey(raw);
  if (!s || s === "PENDING" || s === "लंबित" || s === "P" || s === "HOLD" || s === "रोका गया") {
    return "pending";
  }
  // Check INELIGIBLE before ELIGIBLE because "INELIGIBLE"/"अयोग्य"/"अपात्र" contain "ELIGIBLE"/"योग्य"/"पात्र"
  if (
    s === "INELIGIBLE" ||
    s === "I" ||
    s === "NO" ||
    s === "AYOGYA" ||
    s === "APATRA" ||
    s.includes("INELIGIB") ||
    s.includes("NOT ELIGIB") ||
    s.includes("REJECT") ||
    s.includes("अयोग्य") ||
    s.includes("अपात्र") ||
    s.includes("अस्वीकृत")
  ) {
    return "ineligible";
  }
  if (
    s.includes("MIGRAT") ||
    s.includes("पलायन") ||
    s === "M" ||
    s === "TEMP MIGRATED" ||
    s === "TEMPORARY MIGRATION"
  ) {
    return "migrated";
  }
  if (
    s === "ELIGIBLE" ||
    s === "E" ||
    s === "YES" ||
    s === "YOGYA" ||
    s === "PATRA" ||
    s === "OK" ||
    s.includes("ELIGIB") ||
    s.includes("APPROV") ||
    s.includes("योग्य") ||
    s.includes("पात्र") ||
    s.includes("स्वीकृत")
  ) {
    return "eligible";
  }
  return "pending";
}

export function toLegacyStatus(st: VerificationStatus): string {
  if (st === "eligible") return "Eligible";
  if (st === "ineligible") return "Ineligible";
  if (st === "migrated") return "TempMigrated";
  return "Pending";
}

export function getStatusHindi(st: VerificationStatus): string {
  if (st === "eligible") return "योग्य";
  if (st === "ineligible") return "अयोग्य";
  if (st === "migrated") return "अस्थाई पलायन";
  return "लंबित";
}

export function cleanRemarksText(raw: unknown): string {
  const t = String(raw == null ? "" : raw).trim();
  const up = t.toUpperCase();
  if (!t || t === "-" || t === "--" || up === "NA" || up === "N/A" || up === "NULL") {
    return "";
  }
  return t;
}

export function hasActualJobCard(jc: unknown): boolean {
  const v = String(jc == null ? "" : jc)
    .trim()
    .toUpperCase();
  if (
    !v ||
    v === "-" ||
    v === "--" ||
    v === "NA" ||
    v === "N/A" ||
    v === "NIL" ||
    v === "NONE" ||
    v === "NULL"
  ) {
    return false;
  }
  if (/^BH-\d{2}-\d{3}-\d{3}-(\d{8}\/)?$/.test(v) || v.endsWith("/") || v.endsWith("-")) {
    return false;
  }
  return v.length >= 6;
}

export function isJunkOrSummaryRecord(rec: Partial<BeneficiaryRecord>): boolean {
  if (!rec || typeof rec !== "object") return true;
  const idRaw = String(rec.id || "").trim();
  const fbKeyRaw = String(rec._fbKey || "").trim();
  const nameRaw = String(rec.name || "").trim();
  const fatherRaw = String(rec.father || "").trim();
  const regRaw = String(rec.regNo || "").trim();
  const gpRaw = String(rec._origPanchayat || rec.panchayat || "").trim();
  const vilRaw = String(rec.village || "").trim();
  const catRaw = String(rec.category || "").trim();

  const nameU = normKey(nameRaw);
  const gpU = normKey(gpRaw);
  const vilU = normKey(vilRaw);
  const regU = normKey(regRaw);
  const catU = normKey(catRaw);

  const hasRealReg = /^BH\d{5,}$/i.test(regRaw);
  const hasRealName =
    Boolean(nameRaw) &&
    !/^[\d.,\s-]+$/.test(nameRaw) &&
    !/^(BENEFICIARY|APPLICANT|NAME|CATE|CATEGORY|TOTAL)$/i.test(nameU);
  const hasRealFather = Boolean(fatherRaw) && fatherRaw !== "-" && !/^[\d.,\s-]+$/.test(fatherRaw);

  if (
    (/^REC_\d+/i.test(idRaw) || /^REC_\d+/i.test(fbKeyRaw)) &&
    !hasRealReg &&
    (!hasRealName || !hasRealFather)
  ) {
    return true;
  }
  if (/^NEW_BEN_/i.test(idRaw) || /^NEW_BEN_/i.test(fbKeyRaw)) {
    return true;
  }

  const totalWord = /^(TOTAL|GRAND\s*TOTAL|SUB[\s-]*TOTAL|कुल|योग|सारांश|SUMMARY)$/i;
  if (totalWord.test(nameU) || totalWord.test(gpU) || totalWord.test(vilU)) return true;
  if (
    /\b(TOTAL|SUBTOTAL|GRAND\s*TOTAL)\b/i.test(nameRaw) ||
    /\b(TOTAL|SUBTOTAL|GRAND\s*TOTAL)\b/i.test(gpRaw)
  ) {
    return true;
  }

  const headerWord =
    /^(BENEFICIARY(\s*NAME)?|APPLICANT(\s*NAME)?|NAME(\s*OF\s*(HEAD\s*OF\s*(HOUSE\s*HOLD|FAMILY)|APPLICANT))?|FATHER(\s*\/\s*HUSBAND(\s*NAME)?)?|HUSBAND(\s*NAME)?|PANCHAYAT|GRAM\s*PANCHAYAT|VILLAGE(\s*\/\s*WARD)?|WARD|CATE(GORY)?|REG(\s*NO|\s*ID)?|REGISTRATION(\s*NO|\s*ID)?|AWAASPLUS\s*ID|JOB\s*CARD(\s*NO)?|STATUS|MOBILE(\s*NO)?|REMARKS?|SR\.?\s*NO\.?|S\.?\s*NO\.?)$/i;
  if (
    headerWord.test(nameU) ||
    headerWord.test(catU) ||
    headerWord.test(vilU) ||
    headerWord.test(regU)
  ) {
    return true;
  }

  if (!hasRealReg && !hasRealName) return true;
  if (!hasRealReg && !hasRealFather && (!vilRaw || vilRaw === "-" || headerWord.test(vilU)))
    return true;

  return false;
}

export function normalizeCategoryValue(rawCat: unknown): string {
  const c = normKey(rawCat);
  if (
    !c ||
    c === "-" ||
    c === "--" ||
    c === "NA" ||
    c === "N/A" ||
    c === "NULL" ||
    c === "CATE" ||
    c === "CATEGORY"
  ) {
    return "";
  }
  if (c === "SCHEDULED CASTE" || c === "S.C." || c === "SC") return "SC";
  if (c === "SCHEDULED TRIBE" || c === "S.T." || c === "ST") return "ST";
  if (
    c === "EBC" ||
    c === "OBC" ||
    c === "EBC/OBC" ||
    c === "OBC/EBC" ||
    c === "BC-1" ||
    c === "BC-2"
  )
    return c;
  if (c === "GENERAL" || c === "GEN" || c === "UR" || c === "OTHERS") return c;
  return c;
}

export function createPanchayatResolver(
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): (rawGp: unknown, jcHint?: unknown) => string {
  const exactMap = new Map<string, string>();
  const noYMap = new Map<string, string>();
  const jcCodeMap = new Map<string, string>();
  const rawStrCache = new Map<string, string>();

  const registerPanchayat = (p: PanchayatInfo) => {
    const pCode = normKey(p.code);
    if (!pCode) return;
    const canon = PANCHAYAT_ALIAS_MAP[pCode] || pCode;
    if (!exactMap.has(pCode)) exactMap.set(pCode, canon);
    const pHi = normKey(p.hi);
    if (pHi && !exactMap.has(pHi)) exactMap.set(pHi, canon);
    const noY = pCode.replace(/Y/g, "");
    if (noY && !noYMap.has(noY)) noYMap.set(noY, canon);
  };

  for (let i = 0; i < masterPanchayats.length; i++) {
    registerPanchayat(masterPanchayats[i]);
  }
  for (let i = 0; i < DEFAULT_PANCHAYATS.length; i++) {
    registerPanchayat(DEFAULT_PANCHAYATS[i]);
  }
  for (let i = 0; i < DEFAULT_PANCHAYATS.length; i++) {
    const p = DEFAULT_PANCHAYATS[i];
    const jc3 = String(p.jcCode || "").padStart(3, "0");
    if (jc3 && !jcCodeMap.has(jc3)) jcCodeMap.set(jc3, normKey(p.code));
  }
  for (let i = 0; i < masterPanchayats.length; i++) {
    const p = masterPanchayats[i];
    const jc3 = String(p.jcCode || "").padStart(3, "0");
    if (jc3 && !jcCodeMap.has(jc3)) jcCodeMap.set(jc3, normKey(p.code));
  }

  return (rawGp: unknown, jcHint?: unknown): string => {
    const rawStr = rawGp == null ? "" : String(rawGp);
    if (!jcHint) {
      const hit = rawStrCache.get(rawStr);
      if (hit !== undefined) return hit;
    }

    let cleaned = normKey(rawStr)
      .replace(/\([^)]*\)/g, "")
      .trim();
    if (PANCHAYAT_ALIAS_MAP[cleaned]) cleaned = PANCHAYAT_ALIAS_MAP[cleaned];

    let resolved = "";
    if (cleaned) {
      resolved = exactMap.get(cleaned) || noYMap.get(cleaned.replace(/Y/g, "")) || "";
    }
    if (!resolved && jcHint) {
      const m = String(jcHint)
        .toUpperCase()
        .match(/BH-07-004-(\d{3})/);
      if (m) {
        resolved = jcCodeMap.get(m[1]) || "";
      }
    }
    const finalCode = resolved || cleaned || "OTHER";
    if (!jcHint && rawStrCache.size < 256) {
      rawStrCache.set(rawStr, finalCode);
    }
    return finalCode;
  };
}

export function getPanchayatCanonical(
  rawGp: unknown,
  jcHint?: unknown,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): string {
  let cleaned = normKey(rawGp)
    .replace(/\([^)]*\)/g, "")
    .trim();
  if (PANCHAYAT_ALIAS_MAP[cleaned]) cleaned = PANCHAYAT_ALIAS_MAP[cleaned];

  const allPanchayats = [...masterPanchayats, ...DEFAULT_PANCHAYATS];
  for (const p of allPanchayats) {
    const pCode = normKey(p.code);
    const pHi = normKey(p.hi);
    if (
      cleaned &&
      (cleaned === pCode ||
        cleaned === pHi ||
        cleaned.replace(/Y/g, "") === pCode.replace(/Y/g, ""))
    ) {
      return PANCHAYAT_ALIAS_MAP[pCode] || pCode;
    }
  }
  if (jcHint) {
    const m = String(jcHint)
      .toUpperCase()
      .match(/BH-07-004-(\d{3})/);
    if (m) {
      const found =
        DEFAULT_PANCHAYATS.find((p) => String(p.jcCode || "").padStart(3, "0") === m[1]) ||
        masterPanchayats.find((p) => String(p.jcCode || "").padStart(3, "0") === m[1]);
      if (found) return normKey(found.code);
    }
  }
  return cleaned || "OTHER";
}

export function getPanchayatInfo(
  gpCode: string,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): PanchayatInfo {
  let code = normKey(gpCode);
  if (PANCHAYAT_ALIAS_MAP[code]) code = PANCHAYAT_ALIAS_MAP[code];

  const fromState = masterPanchayats.find((p) => {
    const pc = normKey(p.code);
    return (
      pc === code ||
      PANCHAYAT_ALIAS_MAP[pc] === code ||
      pc.replace(/Y/g, "") === code.replace(/Y/g, "")
    );
  });
  const fromDefault = DEFAULT_PANCHAYATS.find((p) => {
    const pc = normKey(p.code);
    return pc === code || pc.replace(/Y/g, "") === code.replace(/Y/g, "");
  });
  if (fromState && fromDefault) {
    return {
      code: fromState.code || fromDefault.code,
      hi: fromState.hi || fromDefault.hi,
      jcCode: fromDefault.jcCode || fromState.jcCode || "",
      url:
        fromState.url && fromState.url.includes("panchregpeople_")
          ? fromState.url
          : fromState.url || fromDefault.url,
    };
  }
  return fromState || fromDefault || { code: code || "OTHER", hi: "", jcCode: "", url: "" };
}

export function getPanchayatVbgramgUrl(
  gpCode: string,
  jcHint = "",
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): string {
  const info = getPanchayatInfo(gpCode, masterPanchayats);
  if (
    info.url &&
    /^https?:\/\//i.test(info.url) &&
    !info.url.toLowerCase().endsWith("/home.aspx")
  ) {
    return info.url;
  }
  let code3 = String(info.jcCode || "").replace(/\D/g, "");
  if (!code3 && jcHint) {
    const m = String(jcHint)
      .toUpperCase()
      .match(/BH-07-004-(\d{3})/);
    if (m) code3 = m[1];
  }
  if (code3) {
    return `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004${code3.padStart(3, "0")}_eng2627.html`;
  }
  return VBGRAMG_PORTAL_URL;
}

export function formatPanchayatDisplay(
  gpCode: string,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): string {
  const info = getPanchayatInfo(gpCode, masterPanchayats);
  return info.hi ? `${info.code} (${info.hi})` : info.code || gpCode || "OTHER";
}

export function getSahayakForPanchayat(
  gpCode: string,
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): SahayakConfig | null {
  const canon = getPanchayatCanonical(gpCode, undefined, masterPanchayats);
  return (
    sahayaks.find(
      (s) =>
        Array.isArray(s.panchayats) &&
        s.panchayats.some((p) => getPanchayatCanonical(p, undefined, masterPanchayats) === canon),
    ) || null
  );
}

function toBoolFlag(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    return (
      s === "true" ||
      s === "1" ||
      s === "yes" ||
      s === "y" ||
      s === "हाँ" ||
      s === "हां" ||
      s === "ha" ||
      s === "haan" ||
      s === "checked" ||
      s === "on"
    );
  }
  return false;
}

function isHoldStatusText(raw: unknown): boolean {
  const s = normKey(raw);
  return s === "HOLD" || s === "ON HOLD" || s === "रोका गया" || s.includes("HOLD /");
}

export function isAlreadySanctioned(rec: Record<string, unknown>): boolean {
  if (!rec || typeof rec !== "object") return false;
  if (toBoolFlag(rec.districtSanctioned ?? rec.District_Sanctioned ?? rec.district_sanctioned)) {
    return true;
  }
  const text = [
    rec.Eligible_For_Sanction,
    rec.eligSanctionNote,
    rec.Sanction_Status,
    rec.sanctionStatus,
    rec.Sanctioned,
    rec.Order_No,
    rec.Remarks,
    rec.remarks,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    /already\s*sanctioned|sanction\s*order|order\s*generated|sanctioned\s*by|जिला\s*स्वीकृत|स्वीकृत\s*हो\s*चुका/i.test(
      text,
    ) && !/not\s*sanctioned|pending|unapproved|अस्वीकृत|लंबित/i.test(text)
  );
}

function parseActivityLog(rawVal: unknown): ActivityLogEntry[] | undefined {
  if (!rawVal) return undefined;
  const arr = Array.isArray(rawVal)
    ? rawVal
    : typeof rawVal === "object"
      ? Object.values(rawVal as Record<string, unknown>)
      : [];
  const cleaned: ActivityLogEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const by = String(obj.by ?? "").trim();
    const at = String(obj.at ?? "").trim();
    const action = String(obj.action ?? "").trim();
    if (by || at || action) {
      cleaned.push({ by, at, action });
    }
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function mergeActivityLogs(
  existing?: ActivityLogEntry[],
  incoming?: ActivityLogEntry[],
): ActivityLogEntry[] | undefined {
  const a = Array.isArray(existing) ? existing : [];
  const b = Array.isArray(incoming) ? incoming : [];
  if (a.length === 0 && b.length === 0) return undefined;
  const seen = new Set<string>();
  const merged: ActivityLogEntry[] = [];
  for (const item of [...a, ...b]) {
    const key = `${item.at}|${item.by}|${item.action}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push({ ...item });
    }
  }
  return merged.length > 50 ? merged.slice(-50) : merged;
}

export function normalizeRecord(
  rawInput: unknown,
  idx = 0,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
  resolvePanchayat?: (rawGp: unknown, jcHint?: unknown) => string,
): BeneficiaryRecord | null {
  if (!rawInput || typeof rawInput !== "object") return null;
  const raw = rawInput as Record<string, unknown>;
  let cachedLowerMap: Record<string, unknown> | null = null;
  const readField = (candidates: string[]): string => {
    for (let i = 0; i < candidates.length; i++) {
      const direct = raw[candidates[i]];
      if (direct != null) {
        const s = String(direct).trim();
        if (s !== "") return s;
      }
    }
    if (cachedLowerMap === null) {
      cachedLowerMap = buildLowerFieldMap(raw);
    }
    return extractFirstField(raw, candidates, cachedLowerMap);
  };

  const jobCardRaw = readField([
    "Job_Card_No",
    "jobCard",
    "jobcard",
    "jc",
    "jobCardNo",
    "job_card",
    "job_card_no",
    "mgnregaJobCard",
    "जॉब कार्ड",
    "जॉब कार्ड नंबर",
  ]);
  const jobCardClean =
    jobCardRaw === "-" || jobCardRaw.toUpperCase() === "NA" || jobCardRaw.toUpperCase() === "N/A"
      ? ""
      : jobCardRaw.toUpperCase();

  const rawGp = readField([
    "Panchayat",
    "panchayat",
    "gp",
    "gramPanchayat",
    "gram_panchayat",
    "panchayatName",
    "पंचायत",
    "ग्राम पंचायत",
  ]);
  const panchayat = resolvePanchayat
    ? resolvePanchayat(rawGp, jobCardClean)
    : getPanchayatCanonical(rawGp, jobCardClean, masterPanchayats);

  let regNo = readField([
    "Registration_ID",
    "regNo",
    "reg",
    "bhId",
    "bh_id",
    "registrationNo",
    "registration_no",
    "registrationId",
    "beneficiaryId",
    "awaasId",
    "awaasplusId",
    "pmayId",
    "पंजीकरण संख्या",
    "पंजीकरण सं.",
  ]);
  const name = readField([
    "Beneficiary_Name",
    "name",
    "ben",
    "beneficiaryName",
    "beneficiary_name",
    "applicantName",
    "labhukName",
    "headName",
    "लाभुक का नाम",
    "लाभुक",
    "नाम",
  ]);
  const father = readField([
    "Father_Husband_Name",
    "father",
    "fh",
    "fatherName",
    "father_name",
    "husbandName",
    "fatherHusband",
    "father_husband",
    "पिता/पति का नाम",
    "पिता का नाम",
    "पिता/पति",
  ]);
  const village = readField([
    "Village_Ward",
    "village",
    "vil",
    "gram",
    "villageName",
    "village_name",
    "ward",
    "tola",
    "ग्राम",
    "गाँव",
    "ग्राम / वार्ड",
  ]);

  if (!regNo) {
    for (const k of Object.keys(raw)) {
      const val = String(raw[k] == null ? "" : raw[k]).trim();
      if (/^BH\d{6,}$/i.test(val)) {
        regNo = val;
        break;
      }
    }
  }

  if (!name && !regNo && !father && panchayat === "OTHER") return null;

  const origFbKey = raw._fbKey ? String(raw._fbKey) : "";
  const id = readField(["id"]) || origFbKey || regNo || `REC_${idx}_${Date.now()}`;
  const category = normalizeCategoryValue(
    readField(["Category", "category", "cat", "caste", "koti", "कोटि", "जाति"]),
  );
  const mobile = readField(["Mobile_No", "mobile", "mob", "phone", "mobileNo", "मोबाइल"]);
  const rawStatusText = readField([
    "Verification_Status",
    "status",
    "st",
    "verificationStatus",
    "verification_status",
    "स्थिति",
  ]);
  const status = normalizeStatusValue(rawStatusText);
  const rejectionReason = cleanRemarksText(
    readField([
      "Rejection_Reason",
      "rejectionReason",
      "rejection_reason",
      "ineligibleReason",
      "अयोग्यता का कारण",
    ]),
  );
  const rawRemarks = cleanRemarksText(
    readField([
      "Remarks",
      "remarks",
      "rem",
      "reason",
      "comment",
      "tippani",
      "note",
      "कारण / टिप्पणी",
      "टिप्पणी",
    ]),
  );
  const remarks =
    rejectionReason && rawRemarks && rejectionReason !== rawRemarks
      ? `${rejectionReason} — ${rawRemarks}`
      : rejectionReason || rawRemarks;

  const rawLogs = parseActivityLog(raw.Activity_Log ?? raw.activityLog);

  const normalized: BeneficiaryRecord = {
    _fbKey: origFbKey,
    _origPanchayat: rawGp || "",
    id: String(id),
    regNo: String(regNo || id),
    name: name || "",
    father: father || "",
    panchayat,
    village: village || "",
    category: category || "",
    jobCard: jobCardClean || "",
    mobile: mobile || "",
    status,
    rejectionReason,
    remarks,
    verifiedDate: readField([
      "Inspection_Date",
      "verifiedDate",
      "vDate",
      "checkDate",
      "date",
      "जांच तिथि",
    ]),
    updatedBy: readField(["Updated_By", "updatedBy", "updBy", "verifiedBy"]),
    updatedTime: readField(["Last_Updated", "updatedTime", "updTime"]),
    sahayakName: readField(["Sahayak_Name", "sahayakName"]),
    priorityOrder: readField([
      "Priority_Order",
      "priorityOrder",
      "priority",
      "rank",
      "प्राथमिकता क्रम",
      "प्राथमिकता",
    ]),
    aadhaarNo: readField([
      "Aadhaar_No",
      "aadhaarNo",
      "aadhaar",
      "aadhar",
      "uid",
      "आधार संख्या",
      "आधार",
    ]),
    chauhaddiNorth: readField(["Chauhaddi_North", "chauhaddiNorth", "north", "उत्तर", "उ०"]),
    chauhaddiSouth: readField(["Chauhaddi_South", "chauhaddiSouth", "south", "दक्षिण", "द०"]),
    chauhaddiEast: readField(["Chauhaddi_East", "chauhaddiEast", "east", "पूर्व", "पू०"]),
    chauhaddiWest: readField(["Chauhaddi_West", "chauhaddiWest", "west", "पश्चिम", "प०"]),
    khataKhesra: readField([
      "Khata_Khesra",
      "khataKhesra",
      "khata",
      "khesra",
      "खाता खेसरा",
      "खाता/खेसरा",
    ]),
    detailsFilled: toBoolFlag(raw.Details_Filled ?? raw.detailsFilled ?? raw.details_filled),
    dataFilledBy: readField(["Data_Filled_By", "dataFilledBy", "data_filled_by"]),
    dataFilledAt: readField(["Data_Filled_At", "dataFilledAt", "data_filled_at"]),
    sanctionExported: toBoolFlag(
      raw.Sanction_Exported ?? raw.sanctionExported ?? raw.sanction_exported,
    ),
    rejectionExported: toBoolFlag(
      raw.Rejection_Exported ?? raw.rejectionExported ?? raw.rejection_exported,
    ),
    sentToDrda: toBoolFlag(raw.Sent_To_DRDA ?? raw.sentToDrda ?? raw.sent_to_drda),
    drdaSentDate: readField(["DRDA_Sent_Date", "drdaSentDate", "drda_sent_date"]),
    drdaSentBy: readField(["DRDA_Sent_By", "drdaSentBy", "drda_sent_by"]),
    holdFromDrda:
      toBoolFlag(raw.Hold_From_DRDA ?? raw.holdFromDrda ?? raw.hold_from_drda) ||
      isHoldStatusText(rawStatusText),
    holdReason: cleanRemarksText(readField(["Hold_Reason", "holdReason", "hold_reason"])),
    holdDate: readField(["Hold_Date", "holdDate", "hold_date"]),
    districtSanctioned:
      toBoolFlag(raw.District_Sanctioned ?? raw.districtSanctioned ?? raw.district_sanctioned) ||
      isAlreadySanctioned(raw),
    eligSanctionNote: readField([
      "Eligible_For_Sanction",
      "eligSanctionNote",
      "Eligible for Sanction",
    ]),
    geoTagged: readField(["Geo_Tagged", "geoTagged", "Geo Tagged"]),
    jcMappedVerified: readField([
      "JC_Mapped_Verified",
      "jcMappedVerified",
      "Job Card No. Mapped & Verified",
      "Job Card No Mapped & Verified",
    ]),
    aadhaarSeeding: readField(["Aadhaar_Seeding", "aadhaarSeeding", "Aadhaar Seeding"]),
    aadhaarVbgramg: readField([
      "Aadhaar_VBGRAMG",
      "aadhaarVbgramg",
      "Aadhaar Matched With VBGRAMG",
    ]),
    aadhaarNotDup1: readField([
      "Aadhaar_Not_Dup1",
      "aadhaarNotDup1",
      "Aadhaar Not Duplicate With PMAYG",
      "Aadhaar Not Duplicate With PMA",
    ]),
    aadhaarNotDup2: readField([
      "Aadhaar_Not_Dup2",
      "aadhaarNotDup2",
      "Aadhaar Not Duplicate With PMAY",
    ]),
    eKycDone: readField(["eKYC_Done", "eKycDone", "e-KYC Done", "eKYC Done"]),
    aiValidation: readField(["AI_Validation", "aiValidation", "AI Validation"]),
    greenRedStatus: readField([
      "Green_Red_Status",
      "greenRedStatus",
      "Current Status (Green/Red)",
      "Current Status",
    ]),
    editCount: Number(raw.Edit_Count || raw.editCount || 0),
    activityLog: rawLogs,
  };

  if (isJunkOrSummaryRecord(normalized)) return null;
  return normalized;
}

export function serializeRecordForFirebase(
  record: BeneficiaryRecord,
  fbRecordsNode: "recordsMap" | "records",
  sahayaks: SahayakConfig[],
  masterPanchayats: PanchayatInfo[],
): Record<string, unknown> {
  if (fbRecordsNode === "recordsMap") {
    const info = getPanchayatInfo(record.panchayat, masterPanchayats);
    const sah = getSahayakForPanchayat(record.panchayat, sahayaks, masterPanchayats);
    return {
      id: record.id,
      Registration_ID: record.regNo || record.id,
      Beneficiary_Name: record.name || "",
      Father_Husband_Name: record.father || "",
      Panchayat: record._origPanchayat || info.code || record.panchayat,
      Village_Ward: record.village || "",
      Category: record.category || "GEN",
      Job_Card_No: record.jobCard || "",
      Mobile_No: record.mobile || "",
      Sahayak_Name: record.sahayakName || (sah ? sah.name : ""),
      Verification_Status: toLegacyStatus(record.status),
      Rejection_Reason:
        record.status === "ineligible" ? record.rejectionReason || record.remarks || "" : "",
      Inspection_Date: record.verifiedDate || "",
      Remarks: record.remarks || "",
      Priority_Order: record.priorityOrder || "",
      Aadhaar_No: record.aadhaarNo || "",
      Chauhaddi_North: record.chauhaddiNorth || "",
      Chauhaddi_South: record.chauhaddiSouth || "",
      Chauhaddi_East: record.chauhaddiEast || "",
      Chauhaddi_West: record.chauhaddiWest || "",
      Khata_Khesra: record.khataKhesra || "",
      Details_Filled: Boolean(record.detailsFilled),
      Sanction_Exported: Boolean(record.sanctionExported),
      Rejection_Exported: Boolean(record.rejectionExported),
      Sent_To_DRDA: Boolean(record.sentToDrda),
      DRDA_Sent_Date: record.drdaSentDate || "",
      DRDA_Sent_By: record.drdaSentBy || "",
      Hold_From_DRDA: Boolean(record.holdFromDrda),
      Hold_Reason: record.holdReason || "",
      Hold_Date: record.holdDate || "",
      District_Sanctioned: Boolean(record.districtSanctioned),
      Eligible_For_Sanction: record.eligSanctionNote || "",
      Geo_Tagged: record.geoTagged || "",
      JC_Mapped_Verified: record.jcMappedVerified || "",
      Aadhaar_Seeding: record.aadhaarSeeding || "",
      Aadhaar_VBGRAMG: record.aadhaarVbgramg || "",
      Aadhaar_Not_Dup1: record.aadhaarNotDup1 || "",
      Aadhaar_Not_Dup2: record.aadhaarNotDup2 || "",
      eKYC_Done: record.eKycDone || "",
      AI_Validation: record.aiValidation || "",
      Green_Red_Status: record.greenRedStatus || "",
      Edit_Count: Number(record.editCount || 0),
      Last_Updated: record.updatedTime || "",
      Updated_By: record.updatedBy || "",
      Data_Filled_By: record.dataFilledBy || "",
      Data_Filled_At: record.dataFilledAt || "",
      Activity_Log: Array.isArray(record.activityLog)
        ? record.activityLog.map((a) => ({
            by: String(a.by || ""),
            at: String(a.at || ""),
            action: String(a.action || ""),
          }))
        : [],
    };
  }
  const clean: Record<string, unknown> = { ...record };
  delete clean._fbKey;
  delete clean._origPanchayat;
  return clean;
}

const JSON_COLLECTION_KEYS = ["recordsMap", "beneficiaries", "records", "data", "items"] as const;

const JSON_IGNORED_META_KEYS = new Set([
  "meta",
  "sahayaks",
  "masterPanchayats",
  "panchayatJobCardCodes",
  "panchayatVbgramgUrls",
  "villageJobCardCodes",
  "villageJobCardPrefixes",
  "learnedVillagePrefixes",
  "jcDirectory",
  "sharedBatches",
  "activityLog",
  "Activity_Log",
]);

function extractFromCollection(
  val: unknown,
  masterPanchayats: PanchayatInfo[],
  resolveGp: (rawGp: unknown, jcHint?: unknown) => string,
): BeneficiaryRecord[] {
  if (!val || typeof val !== "object") return [];
  const out: BeneficiaryRecord[] = [];
  if (Array.isArray(val)) {
    for (let idx = 0; idx < val.length; idx++) {
      const item = val[idx];
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const rec = normalizeRecord(item, idx, masterPanchayats, resolveGp);
      if (rec) out.push(rec);
    }
  } else {
    const mapVal = val as Record<string, unknown>;
    const keys = Object.keys(mapVal);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const item = mapVal[k];
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const rawObj = item as Record<string, unknown>;
      const existingFbKey = typeof rawObj._fbKey === "string" ? rawObj._fbKey.trim() : "";
      const hasExplicitId = rawObj.id != null && String(rawObj.id).trim() !== "";
      const fbKey = existingFbKey || (!hasExplicitId && /^\d+$/.test(k) ? "" : k);
      const rec = normalizeRecord(
        fbKey ? { ...rawObj, _fbKey: fbKey } : rawObj,
        i,
        masterPanchayats,
        resolveGp,
      );
      if (rec) out.push(rec);
    }
  }
  return out;
}

export function extractRecordsFromAnyNode(
  val: unknown,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): BeneficiaryRecord[] {
  if (!val || typeof val !== "object") return [];
  const resolveGp = createPanchayatResolver(masterPanchayats);
  return extractFromCollection(val, masterPanchayats, resolveGp);
}

function findBeneficiariesInNode(
  node: unknown,
  masterPanchayats: PanchayatInfo[],
  resolveGp: (rawGp: unknown, jcHint?: unknown) => string,
  depth: number,
): BeneficiaryRecord[] {
  if (!node || typeof node !== "object") return [];

  if (Array.isArray(node)) {
    return extractFromCollection(node, masterPanchayats, resolveGp);
  }

  const obj = node as Record<string, unknown>;

  // 1) Prefer known collection containers (array or RTDB map)
  for (const key of JSON_COLLECTION_KEYS) {
    const candidate = obj[key];
    if (!candidate || typeof candidate !== "object") continue;
    const found = findBeneficiariesInNode(candidate, masterPanchayats, resolveGp, depth + 1);
    if (found.length > 0) return found;
  }

  // 2) Direct flat map { id1: {...}, id2: {...} }
  const directMap = extractFromCollection(obj, masterPanchayats, resolveGp);
  if (directMap.length > 0) return directMap;

  // 3) Nested Firebase RTDB root wrapper(s), e.g. { khizarsarai_pmayg_portal: { meta, recordsMap } }
  if (depth < 4) {
    let best: BeneficiaryRecord[] = [];
    for (const key of Object.keys(obj)) {
      if (JSON_IGNORED_META_KEYS.has(key)) continue;
      const child = obj[key];
      if (!child || typeof child !== "object") continue;
      const found = findBeneficiariesInNode(child, masterPanchayats, resolveGp, depth + 1);
      if (found.length > best.length) best = found;
    }
    if (best.length > 0) return best;
  }

  return [];
}

/**
 * Automatically extracts and normalizes beneficiary records from any supported JSON upload:
 * - Direct array: `[ { ... }, { ... } ]`
 * - Wrapped collections (array or map): `{ beneficiaries: ... }`, `{ recordsMap: ... }`, `{ records: ... }`, `{ data: ... }`, `{ items: ... }`
 * - Nested Firebase RTDB export: `{ khizarsarai_pmayg_portal: { meta: {...}, recordsMap: { ... } } }`
 * - Flat RTDB map: `{ id1: { ... }, id2: { ... } }`
 * - Single beneficiary object fallback
 */
export function extractBeneficiariesFromJson(
  parsed: unknown,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): BeneficiaryRecord[] {
  if (!parsed || typeof parsed !== "object") return [];
  const resolveGp = createPanchayatResolver(masterPanchayats);
  const found = findBeneficiariesInNode(parsed, masterPanchayats, resolveGp, 0);
  if (found.length > 0) return found;

  if (!Array.isArray(parsed)) {
    const single = normalizeRecord(parsed, 0, masterPanchayats, resolveGp);
    if (single) return [single];
  }
  return [];
}

export function mergeRecordsPreservingUpdates(
  baseList: BeneficiaryRecord[],
  overlayList: BeneficiaryRecord[],
): BeneficiaryRecord[] {
  const result: BeneficiaryRecord[] = [];
  const byId = new Map<string, number>();
  const byReg = new Map<string, number>();

  const combine = (existing: BeneficiaryRecord, incoming: BeneficiaryRecord): BeneficiaryRecord => {
    const merged: BeneficiaryRecord = { ...existing };
    if (incoming.name) merged.name = incoming.name;
    if (incoming.father) merged.father = incoming.father;
    if (incoming.panchayat && incoming.panchayat !== "OTHER") merged.panchayat = incoming.panchayat;
    if (incoming.village) merged.village = incoming.village;
    if (incoming.category) merged.category = incoming.category;
    if (incoming.mobile) merged.mobile = incoming.mobile;
    if (incoming._fbKey) merged._fbKey = incoming._fbKey;
    if (incoming._origPanchayat) merged._origPanchayat = incoming._origPanchayat;
    if (incoming.sahayakName) merged.sahayakName = incoming.sahayakName;

    if (hasActualJobCard(incoming.jobCard)) {
      merged.jobCard = incoming.jobCard;
    }
    if (incoming.status && incoming.status !== "pending") {
      merged.status = incoming.status;
      merged.remarks = incoming.remarks || merged.remarks;
      merged.rejectionReason = incoming.rejectionReason || merged.rejectionReason;
      merged.verifiedDate = incoming.verifiedDate || merged.verifiedDate;
      merged.updatedBy = incoming.updatedBy || merged.updatedBy;
      merged.updatedTime = incoming.updatedTime || merged.updatedTime;
    } else {
      if (incoming.remarks && !merged.remarks) merged.remarks = incoming.remarks;
      if (incoming.rejectionReason && !merged.rejectionReason) {
        merged.rejectionReason = incoming.rejectionReason;
      }
      if (incoming.verifiedDate && !merged.verifiedDate) {
        merged.verifiedDate = incoming.verifiedDate;
      }
    }
    if (incoming.priorityOrder) merged.priorityOrder = incoming.priorityOrder;
    if (incoming.aadhaarNo) merged.aadhaarNo = incoming.aadhaarNo;
    if (incoming.chauhaddiNorth) merged.chauhaddiNorth = incoming.chauhaddiNorth;
    if (incoming.chauhaddiSouth) merged.chauhaddiSouth = incoming.chauhaddiSouth;
    if (incoming.chauhaddiEast) merged.chauhaddiEast = incoming.chauhaddiEast;
    if (incoming.chauhaddiWest) merged.chauhaddiWest = incoming.chauhaddiWest;
    if (incoming.khataKhesra) merged.khataKhesra = incoming.khataKhesra;
    if (incoming.detailsFilled) merged.detailsFilled = true;
    if (incoming.dataFilledBy) merged.dataFilledBy = incoming.dataFilledBy;
    if (incoming.dataFilledAt) merged.dataFilledAt = incoming.dataFilledAt;
    if (incoming.sanctionExported) merged.sanctionExported = true;
    if (incoming.rejectionExported) merged.rejectionExported = true;
    if (incoming.sentToDrda) {
      merged.sentToDrda = true;
      merged.holdFromDrda = false;
      merged.drdaSentDate = incoming.drdaSentDate || merged.drdaSentDate;
      merged.drdaSentBy = incoming.drdaSentBy || merged.drdaSentBy;
    }
    if (incoming.holdFromDrda && !merged.sentToDrda && !merged.districtSanctioned) {
      merged.holdFromDrda = true;
      merged.holdReason = incoming.holdReason || merged.holdReason;
      merged.holdDate = incoming.holdDate || merged.holdDate;
    }
    if (incoming.districtSanctioned) {
      merged.districtSanctioned = true;
      merged.sentToDrda = true;
      merged.holdFromDrda = false;
      merged.drdaSentDate = incoming.drdaSentDate || merged.drdaSentDate;
      merged.drdaSentBy = incoming.drdaSentBy || merged.drdaSentBy;
    }
    if (Number(incoming.editCount || 0) > Number(merged.editCount || 0)) {
      merged.editCount = Number(incoming.editCount);
    }
    if (incoming.updatedBy && !merged.updatedBy) merged.updatedBy = incoming.updatedBy;
    if (incoming.updatedTime && !merged.updatedTime) merged.updatedTime = incoming.updatedTime;
    if (incoming.eligSanctionNote) merged.eligSanctionNote = incoming.eligSanctionNote;
    if (incoming.geoTagged) merged.geoTagged = incoming.geoTagged;
    if (incoming.jcMappedVerified) merged.jcMappedVerified = incoming.jcMappedVerified;
    if (incoming.aadhaarSeeding) merged.aadhaarSeeding = incoming.aadhaarSeeding;
    if (incoming.aadhaarVbgramg) merged.aadhaarVbgramg = incoming.aadhaarVbgramg;
    if (incoming.aadhaarNotDup1) merged.aadhaarNotDup1 = incoming.aadhaarNotDup1;
    if (incoming.aadhaarNotDup2) merged.aadhaarNotDup2 = incoming.aadhaarNotDup2;
    if (incoming.eKycDone) merged.eKycDone = incoming.eKycDone;
    if (incoming.aiValidation) merged.aiValidation = incoming.aiValidation;
    if (incoming.greenRedStatus) merged.greenRedStatus = incoming.greenRedStatus;
    const mergedLogs = mergeActivityLogs(merged.activityLog, incoming.activityLog);
    if (mergedLogs) {
      merged.activityLog = mergedLogs;
    }
    return merged;
  };

  for (const r of baseList) {
    if (isJunkOrSummaryRecord(r)) continue;
    const idx = result.length;
    result.push({ ...r });
    if (r.id) byId.set(normKey(r.id), idx);
    if (r.regNo) byReg.set(normKey(r.regNo), idx);
  }

  for (const inc of overlayList) {
    if (isJunkOrSummaryRecord(inc)) continue;
    const idK = normKey(inc.id);
    const regK = normKey(inc.regNo);
    const hitIdx = (idK ? byId.get(idK) : undefined) ?? (regK ? byReg.get(regK) : undefined);
    if (hitIdx !== undefined) {
      result[hitIdx] = combine(result[hitIdx], inc);
    } else {
      const idx = result.length;
      result.push({ ...inc });
      if (idK) byId.set(idK, idx);
      if (regK) byReg.set(regK, idx);
    }
  }

  return result;
}

export function learnVillageJobCardPrefixesFromRecords(
  records: BeneficiaryRecord[],
): Record<string, string> {
  const votes: Record<string, Record<string, number>> = {};
  for (const r of records) {
    if (!r.panchayat || !r.village || !hasActualJobCard(r.jobCard)) continue;
    const m = String(r.jobCard)
      .toUpperCase()
      .match(/^(BH-\d{2}-\d{3}-\d{3}-\d{8}\/)/);
    if (!m) continue;
    const vk = normVillageKey(r.panchayat, r.village);
    if (!votes[vk]) votes[vk] = {};
    votes[vk][m[1]] = (votes[vk][m[1]] || 0) + 1;
  }

  const learned: Record<string, string> = {};
  for (const vk of Object.keys(votes)) {
    let bestPrefix = "";
    let bestCount = 0;
    for (const pref of Object.keys(votes[vk])) {
      if (votes[vk][pref] > bestCount) {
        bestCount = votes[vk][pref];
        bestPrefix = pref;
      }
    }
    if (bestPrefix) learned[vk] = bestPrefix;
  }
  return learned;
}

export function getVillagePrefix(
  gpCode: string,
  villageName: string,
  villageJobCardPrefixes: Record<string, string>,
  learnedVillagePrefixes: Record<string, string>,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): { prefix: string; isVillageExact: boolean } {
  const gp = getPanchayatCanonical(gpCode, undefined, masterPanchayats);
  const vk = normVillageKey(gp, villageName);

  if (villageName && villageJobCardPrefixes[vk]) {
    return { prefix: villageJobCardPrefixes[vk], isVillageExact: true };
  }
  if (villageName && DEFAULT_VILLAGE_JC_PREFIXES[vk]) {
    return { prefix: DEFAULT_VILLAGE_JC_PREFIXES[vk], isVillageExact: true };
  }
  if (villageName && learnedVillagePrefixes[vk]) {
    return { prefix: learnedVillagePrefixes[vk], isVillageExact: true };
  }
  const info = getPanchayatInfo(gp, masterPanchayats);
  const code3 = String(info.jcCode || "")
    .replace(/\D/g, "")
    .padStart(3, "0");
  if (code3 && code3 !== "000") {
    return { prefix: `BH-07-004-${code3}-`, isVillageExact: false };
  }
  return { prefix: "BH-07-004-", isVillageExact: false };
}

export function validateJobCardCode(
  r: BeneficiaryRecord,
  villageJobCardPrefixes: Record<string, string>,
  learnedVillagePrefixes: Record<string, string>,
  masterPanchayats: PanchayatInfo[] = DEFAULT_PANCHAYATS,
): { valid: boolean; message: string } {
  if (!hasActualJobCard(r.jobCard)) {
    return { valid: true, message: "" };
  }
  const jc = String(r.jobCard).trim().toUpperCase();
  const m = jc.match(/^BH-07-004-(\d{3})-(\d{8})\//);
  if (!m) {
    return { valid: true, message: "" };
  }

  const jcGpCode = m[1];
  const jcVilCode = m[2];
  const gpInfo = getPanchayatInfo(r.panchayat, masterPanchayats);
  const expectedGpCode = String(gpInfo.jcCode || "")
    .replace(/\D/g, "")
    .padStart(3, "0");

  if (expectedGpCode && expectedGpCode !== "000" && jcGpCode !== expectedGpCode) {
    return {
      valid: false,
      message: `गलत पंचायत कोड (${jcGpCode}, सही: ${expectedGpCode})`,
    };
  }

  const prefObj = getVillagePrefix(
    r.panchayat,
    r.village,
    villageJobCardPrefixes,
    learnedVillagePrefixes,
    masterPanchayats,
  );
  if (prefObj.isVillageExact) {
    const expM = prefObj.prefix.match(/^BH-07-004-\d{3}-(\d{8})\//);
    if (expM && expM[1] !== jcVilCode) {
      let ownerVil = "";
      const mergedMap = {
        ...learnedVillagePrefixes,
        ...DEFAULT_VILLAGE_JC_PREFIXES,
        ...villageJobCardPrefixes,
      };
      const targetGp = getPanchayatCanonical(r.panchayat, undefined, masterPanchayats);
      for (const k of Object.keys(mergedMap)) {
        const [kGp, kVil] = k.split("|");
        if (kGp === targetGp && String(mergedMap[k]).includes(`-${jcVilCode}/`)) {
          ownerVil = kVil;
          break;
        }
      }
      const extra = ownerVil ? ` — ${ownerVil} का कोड` : `, सही: ${expM[1]}`;
      return {
        valid: false,
        message: `गलत ग्राम कोड (${jcVilCode}${extra})`,
      };
    }
  }
  return { valid: true, message: "" };
}

export function analyzeDuplicates(recordsList: BeneficiaryRecord[]): DuplicateAnalysis {
  const list = recordsList || [];
  const keepList: BeneficiaryRecord[] = [];
  const removeList: DuplicateRemovalItem[] = [];
  const seenById = new Map<string, number>();
  const seenByReg = new Map<string, number>();
  const seenByIdentity = new Map<string, number>();

  const isDemoRec = (r: BeneficiaryRecord) => {
    const k = String(r._fbKey || r.id || "").toUpperCase();
    return k.startsWith("DEMO_") || k.startsWith("SAMPLE_");
  };

  const isUnmatchedTempRec = (r: BeneficiaryRecord) => {
    const k = String(r._fbKey || r.id || "").toUpperCase();
    const hasRealReg = /^BH\d{5,}$/i.test(String(r.regNo || "").trim());
    return /^REC_\d+/.test(k) && !hasRealReg;
  };

  const scoreRecord = (r: BeneficiaryRecord) => {
    let s = 0;
    if (r.status && r.status !== "pending") s += 10;
    if (hasActualJobCard(r.jobCard)) s += 8;
    if (r.name) s += 4;
    if (r.father) s += 3;
    if (r.village) s += 2;
    if (/^BH\d+/i.test(r.regNo || "")) s += 2;
    if (r.remarks) s += 1;
    return s;
  };

  const mergeIntoKeeper = (keeper: BeneficiaryRecord, dup: BeneficiaryRecord) => {
    if (!keeper.name && dup.name) keeper.name = dup.name;
    if (!keeper.father && dup.father) keeper.father = dup.father;
    if (!keeper.village && dup.village) keeper.village = dup.village;
    if (!keeper.category && dup.category) keeper.category = dup.category;
    if (!keeper.mobile && dup.mobile) keeper.mobile = dup.mobile;
    if (keeper.status === "pending" && dup.status && dup.status !== "pending") {
      keeper.status = dup.status;
      keeper.remarks = dup.remarks || keeper.remarks;
      keeper.verifiedDate = dup.verifiedDate || keeper.verifiedDate;
      keeper.updatedBy = dup.updatedBy || keeper.updatedBy;
      keeper.updatedTime = dup.updatedTime || keeper.updatedTime;
    }
    if (!hasActualJobCard(keeper.jobCard) && hasActualJobCard(dup.jobCard)) {
      keeper.jobCard = dup.jobCard;
    }
    if (!keeper.aadhaarNo && dup.aadhaarNo) keeper.aadhaarNo = dup.aadhaarNo;
    if (!keeper.khataKhesra && dup.khataKhesra) keeper.khataKhesra = dup.khataKhesra;
    if (dup.detailsFilled) keeper.detailsFilled = true;
    if (!keeper.dataFilledBy && dup.dataFilledBy) keeper.dataFilledBy = dup.dataFilledBy;
    if (!keeper.dataFilledAt && dup.dataFilledAt) keeper.dataFilledAt = dup.dataFilledAt;
    const mergedLogs = mergeActivityLogs(keeper.activityLog, dup.activityLog);
    if (mergedLogs) keeper.activityLog = mergedLogs;
    if (!keeper.chauhaddiNorth && dup.chauhaddiNorth) keeper.chauhaddiNorth = dup.chauhaddiNorth;
    if (!keeper.chauhaddiSouth && dup.chauhaddiSouth) keeper.chauhaddiSouth = dup.chauhaddiSouth;
    if (!keeper.chauhaddiEast && dup.chauhaddiEast) keeper.chauhaddiEast = dup.chauhaddiEast;
    if (!keeper.chauhaddiWest && dup.chauhaddiWest) keeper.chauhaddiWest = dup.chauhaddiWest;
  };

  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (isJunkOrSummaryRecord(raw)) {
      removeList.push({ record: { ...raw }, reason: "TOTAL / हेडर / अधूरी कचरा पंक्ति" });
      continue;
    }
    if (isUnmatchedTempRec(raw)) {
      removeList.push({ record: { ...raw }, reason: "अस्थायी REC ID — सूची में बिना BH ID के रिकॉर्ड" });
      continue;
    }
    if (isDemoRec(raw)) {
      removeList.push({ record: { ...raw }, reason: "डेमो / सैंपल रिकॉर्ड" });
      continue;
    }

    const idKey = normKey(raw.id || "");
    const regKey = normKey(raw.regNo || "");
    const nameKey = normKey(raw.name || "");
    const fatherKey = normKey(raw.father || "");
    const gpKey = normKey(raw.panchayat || "");
    const vilKey = normKey(raw.village || "");
    const identityKey =
      nameKey && fatherKey && gpKey ? `${gpKey}|${vilKey}|${nameKey}|${fatherKey}` : "";

    let matchIdx = -1;
    let matchReason = "";

    if (idKey && seenById.has(idKey)) {
      matchIdx = seenById.get(idKey)!;
      matchReason = "समान ID डुप्लिकेट";
    } else if (regKey && seenByReg.has(regKey)) {
      matchIdx = seenByReg.get(regKey)!;
      matchReason = "समान पंजीकरण सं. (BH ID) डुप्लिकेट";
    } else if (identityKey && seenByIdentity.has(identityKey)) {
      matchIdx = seenByIdentity.get(identityKey)!;
      matchReason = "समान नाम + पिता/पति + ग्राम डुप्लिकेट";
    }

    if (matchIdx >= 0) {
      const existing = keepList[matchIdx];
      if (scoreRecord(raw) > scoreRecord(existing)) {
        const cloned = { ...raw };
        mergeIntoKeeper(cloned, existing);
        removeList.push({ record: existing, reason: matchReason, mergedInto: cloned });
        keepList[matchIdx] = cloned;
      } else {
        const clonedKeeper = { ...existing };
        mergeIntoKeeper(clonedKeeper, raw);
        keepList[matchIdx] = clonedKeeper;
        removeList.push({ record: { ...raw }, reason: matchReason, mergedInto: clonedKeeper });
      }
      const k = keepList[matchIdx];
      if (normKey(k.id)) seenById.set(normKey(k.id), matchIdx);
      if (normKey(k.regNo)) seenByReg.set(normKey(k.regNo), matchIdx);
      if (identityKey) seenByIdentity.set(identityKey, matchIdx);
    } else {
      const idx = keepList.length;
      keepList.push(raw);
      if (idKey) seenById.set(idKey, idx);
      if (regKey) seenByReg.set(regKey, idx);
      if (identityKey) seenByIdentity.set(identityKey, idx);
    }
  }

  return { keepList, removeList };
}

export interface JobCardSuggestion {
  jobCard: string;
  name: string;
  father: string;
  village: string;
  isDeleted: boolean;
  hasHindi: boolean;
  label: string;
  searchText: string;
}

export function getJobCardSuggestionsForRecord(
  r: BeneficiaryRecord,
  jcDirectory: JobCardDirectoryEntry[],
  allRecords: BeneficiaryRecord[],
  masterPanchayats: PanchayatInfo[],
  queryText = "",
): JobCardSuggestion[] {
  const gp = getPanchayatCanonical(r.panchayat, undefined, masterPanchayats);
  const targetInfo = getPanchayatInfo(gp, masterPanchayats);
  const expectedGpCode = String(targetInfo.jcCode || "")
    .replace(/\D/g, "")
    .padStart(3, "0");
  const q = normKey(queryText);
  const seen = new Set<string>();
  const items: JobCardSuggestion[] = [];

  const belongsToSamePanchayat = (jcNorm: string, itemGpRaw: string) => {
    if (!gp || gp === "OTHER") return true;
    const m = String(jcNorm || "")
      .toUpperCase()
      .match(/^BH-07-004-(\d{3})-/);
    if (m) {
      return expectedGpCode && expectedGpCode !== "000" ? m[1] === expectedGpCode : false;
    }
    const canonItemGp = getPanchayatCanonical(itemGpRaw, jcNorm, masterPanchayats);
    return canonItemGp === gp;
  };

  const pushItem = (
    jcNorm: string,
    name: string,
    father: string,
    panchayat: string,
    village: string,
  ) => {
    const jc = String(jcNorm || "")
      .trim()
      .toUpperCase();
    if (!hasActualJobCard(jc) || seen.has(jc)) return;
    if (!belongsToSamePanchayat(jc, panchayat)) return;
    seen.add(jc);
    const cleanName = String(name || "").trim();
    const cleanFather = String(father || "").trim();
    const isDeleted = /\(DELETED\)/i.test(cleanName);
    const hasHindi = /[\u0900-\u097F]/.test(cleanName) || /[\u0900-\u097F]/.test(cleanFather);
    const parentPart = cleanFather ? ` (पिता/पति: ${cleanFather})` : "";
    const label = [
      jc,
      cleanName ? `${cleanName}${parentPart}` : cleanFather ? `पिता/पति: ${cleanFather}` : "",
    ]
      .filter(Boolean)
      .join(" - ");
    items.push({
      jobCard: jc,
      name: cleanName,
      father: cleanFather,
      village: village || "",
      isDeleted,
      hasHindi,
      label,
      searchText: `${jc} ${cleanName} ${cleanFather} ${village || ""}`,
    });
  };

  for (const d of jcDirectory) {
    pushItem(d.jobCard, d.name, d.father, d.panchayat, d.village);
  }
  for (const rec of allRecords) {
    if (hasActualJobCard(rec.jobCard)) {
      pushItem(rec.jobCard, rec.name, rec.father, rec.panchayat, rec.village);
    }
  }

  const filtered = q
    ? items.filter(
        (it) =>
          matchesSearchQuery(it.searchText, queryText) || matchesSearchQuery(it.father, queryText),
      )
    : items;

  const targetName = normKey(r.name);
  const targetFather = normKey(r.father);
  const targetNamePhon = phoneticNormalize(r.name);
  const targetFatherPhon = phoneticNormalize(r.father);
  const targetVil = normKey(r.village);

  filtered.sort((a, b) => {
    if (a.isDeleted !== b.isDeleted) return a.isDeleted ? 1 : -1;
    if (a.hasHindi !== b.hasHindi) return a.hasHindi ? 1 : -1;

    const score = (it: JobCardSuggestion) => {
      let s = 0;
      const aName = normKey(it.name);
      const aFather = normKey(it.father);
      const aNamePhon = phoneticNormalize(it.name);
      const aFatherPhon = phoneticNormalize(it.father);
      if (q && matchesSearchQuery(it.father, queryText)) s += 14;
      if (q && matchesSearchQuery(it.name, queryText)) s += 12;
      if (
        targetName &&
        (aName.includes(targetName) ||
          targetName.includes(aName) ||
          (targetNamePhon && aNamePhon.includes(targetNamePhon)))
      )
        s += 10;
      if (
        targetFather &&
        (aFather.includes(targetFather) ||
          targetFather.includes(aFather) ||
          (targetFatherPhon && aFatherPhon.includes(targetFatherPhon)))
      )
        s += 8;
      if (targetVil && normKey(it.village) === targetVil) s += 3;
      return s;
    };
    return score(b) - score(a) || a.jobCard.localeCompare(b.jobCard);
  });

  return filtered.slice(0, 60);
}

// Khizarsarai PMAY-G Awas 2.0 Verification — Cloudflare Worker API (D1)
// Worker URL: https://pmayg-api.baiju-verma.workers.dev
// Binding: DB -> khizarsarai-pmayg-db (4dfc2092-3662-40e1-a4b0-458e9b178817)

const DEFAULT_ALLOWED_ORIGIN = "https://baijuverma.github.io";
const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_PAGE_LIMIT = 100;
const D1_BATCH_CHUNK = 50;

const BENEFICIARY_SELECT_COLUMNS = [
  "id",
  "orig_panchayat",
  "reg_no",
  "name",
  "father",
  "panchayat",
  "village",
  "category",
  "job_card",
  "mobile",
  "status",
  "rejection_reason",
  "remarks",
  "verified_date",
  "updated_by",
  "updated_time",
  "sahayak_name",
  "priority_order",
  "aadhaar_no",
  "chauhaddi_north",
  "chauhaddi_south",
  "chauhaddi_east",
  "chauhaddi_west",
  "khata_khesra",
  "details_filled",
  "data_filled_by",
  "data_filled_at",
  "sanction_exported",
  "rejection_exported",
  "sent_to_drda",
  "drda_sent_date",
  "drda_sent_by",
  "hold_from_drda",
  "hold_reason",
  "hold_date",
  "district_sanctioned",
  "elig_sanction_note",
  "geo_tagged",
  "jc_mapped_verified",
  "aadhaar_seeding",
  "aadhaar_vbgramg",
  "aadhaar_not_dup1",
  "aadhaar_not_dup2",
  "ekyc_done",
  "ai_validation",
  "green_red_status",
  "edit_count",
  "activity_log",
  "created_at",
  "updated_at",
].join(", ");

const UPSERT_BENEFICIARY_SQL = `
INSERT INTO beneficiaries (
  id, orig_panchayat, reg_no, name, father, panchayat, village, category,
  job_card, mobile, status, rejection_reason, remarks, verified_date,
  updated_by, updated_time, sahayak_name, priority_order, aadhaar_no,
  chauhaddi_north, chauhaddi_south, chauhaddi_east, chauhaddi_west,
  khata_khesra, details_filled, data_filled_by, data_filled_at,
  sanction_exported, rejection_exported, sent_to_drda, drda_sent_date,
  drda_sent_by, hold_from_drda, hold_reason, hold_date, district_sanctioned,
  elig_sanction_note, geo_tagged, jc_mapped_verified, aadhaar_seeding,
  aadhaar_vbgramg, aadhaar_not_dup1, aadhaar_not_dup2, ekyc_done,
  ai_validation, green_red_status, edit_count, activity_log, updated_at
) VALUES (
  ?, ?, ?, ?, ?, ?, ?, ?,
  ?, ?, ?, ?, ?, ?,
  ?, ?, ?, ?, ?,
  ?, ?, ?, ?,
  ?, ?, ?, ?,
  ?, ?, ?, ?,
  ?, ?, ?, ?, ?,
  ?, ?, ?, ?,
  ?, ?, ?, ?,
  ?, ?, ?, ?, ?
)
ON CONFLICT(id) DO UPDATE SET
  orig_panchayat = excluded.orig_panchayat,
  reg_no = excluded.reg_no,
  name = excluded.name,
  father = excluded.father,
  panchayat = excluded.panchayat,
  village = excluded.village,
  category = excluded.category,
  job_card = excluded.job_card,
  mobile = excluded.mobile,
  status = excluded.status,
  rejection_reason = excluded.rejection_reason,
  remarks = excluded.remarks,
  verified_date = excluded.verified_date,
  updated_by = excluded.updated_by,
  updated_time = excluded.updated_time,
  sahayak_name = excluded.sahayak_name,
  priority_order = excluded.priority_order,
  aadhaar_no = excluded.aadhaar_no,
  chauhaddi_north = excluded.chauhaddi_north,
  chauhaddi_south = excluded.chauhaddi_south,
  chauhaddi_east = excluded.chauhaddi_east,
  chauhaddi_west = excluded.chauhaddi_west,
  khata_khesra = excluded.khata_khesra,
  details_filled = excluded.details_filled,
  data_filled_by = excluded.data_filled_by,
  data_filled_at = excluded.data_filled_at,
  sanction_exported = excluded.sanction_exported,
  rejection_exported = excluded.rejection_exported,
  sent_to_drda = excluded.sent_to_drda,
  drda_sent_date = excluded.drda_sent_date,
  drda_sent_by = excluded.drda_sent_by,
  hold_from_drda = excluded.hold_from_drda,
  hold_reason = excluded.hold_reason,
  hold_date = excluded.hold_date,
  district_sanctioned = excluded.district_sanctioned,
  elig_sanction_note = excluded.elig_sanction_note,
  geo_tagged = excluded.geo_tagged,
  jc_mapped_verified = excluded.jc_mapped_verified,
  aadhaar_seeding = excluded.aadhaar_seeding,
  aadhaar_vbgramg = excluded.aadhaar_vbgramg,
  aadhaar_not_dup1 = excluded.aadhaar_not_dup1,
  aadhaar_not_dup2 = excluded.aadhaar_not_dup2,
  ekyc_done = excluded.ekyc_done,
  ai_validation = excluded.ai_validation,
  green_red_status = excluded.green_red_status,
  edit_count = excluded.edit_count,
  activity_log = excluded.activity_log,
  updated_at = excluded.updated_at
`;

const UPSERT_JC_SQL = `
INSERT INTO jc_directory (job_card, name, father, panchayat, village, updated_at)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(job_card) DO UPDATE SET
  name = excluded.name,
  father = excluded.father,
  panchayat = excluded.panchayat,
  village = excluded.village,
  updated_at = excluded.updated_at
`;

// Strict allowlist mapping incoming PATCH keys (camelCase, snake_case, legacy Firebase keys) -> SQL columns
const PATCH_FIELD_MAP = {
  _origPanchayat: { col: "orig_panchayat", type: "text" },
  orig_panchayat: { col: "orig_panchayat", type: "text" },
  regNo: { col: "reg_no", type: "text" },
  reg_no: { col: "reg_no", type: "text" },
  Registration_ID: { col: "reg_no", type: "text" },
  name: { col: "name", type: "text" },
  Beneficiary_Name: { col: "name", type: "text" },
  father: { col: "father", type: "text" },
  Father_Husband_Name: { col: "father", type: "text" },
  panchayat: { col: "panchayat", type: "panchayat" },
  Panchayat: { col: "panchayat", type: "panchayat" },
  village: { col: "village", type: "text" },
  Village_Ward: { col: "village", type: "text" },
  category: { col: "category", type: "text" },
  Category: { col: "category", type: "text" },
  jobCard: { col: "job_card", type: "upper" },
  job_card: { col: "job_card", type: "upper" },
  Job_Card_No: { col: "job_card", type: "upper" },
  mobile: { col: "mobile", type: "text" },
  Mobile_No: { col: "mobile", type: "text" },
  status: { col: "status", type: "status" },
  Verification_Status: { col: "status", type: "status" },
  rejectionReason: { col: "rejection_reason", type: "text" },
  rejection_reason: { col: "rejection_reason", type: "text" },
  Rejection_Reason: { col: "rejection_reason", type: "text" },
  remarks: { col: "remarks", type: "text" },
  Remarks: { col: "remarks", type: "text" },
  verifiedDate: { col: "verified_date", type: "text" },
  verified_date: { col: "verified_date", type: "text" },
  Inspection_Date: { col: "verified_date", type: "text" },
  updatedBy: { col: "updated_by", type: "text" },
  updated_by: { col: "updated_by", type: "text" },
  Updated_By: { col: "updated_by", type: "text" },
  updatedTime: { col: "updated_time", type: "text" },
  updated_time: { col: "updated_time", type: "text" },
  Last_Updated: { col: "updated_time", type: "text" },
  sahayakName: { col: "sahayak_name", type: "text" },
  sahayak_name: { col: "sahayak_name", type: "text" },
  Sahayak_Name: { col: "sahayak_name", type: "text" },
  priorityOrder: { col: "priority_order", type: "text" },
  priority_order: { col: "priority_order", type: "text" },
  Priority_Order: { col: "priority_order", type: "text" },
  aadhaarNo: { col: "aadhaar_no", type: "text" },
  aadhaar_no: { col: "aadhaar_no", type: "text" },
  Aadhaar_No: { col: "aadhaar_no", type: "text" },
  chauhaddiNorth: { col: "chauhaddi_north", type: "text" },
  chauhaddi_north: { col: "chauhaddi_north", type: "text" },
  Chauhaddi_North: { col: "chauhaddi_north", type: "text" },
  chauhaddiSouth: { col: "chauhaddi_south", type: "text" },
  chauhaddi_south: { col: "chauhaddi_south", type: "text" },
  Chauhaddi_South: { col: "chauhaddi_south", type: "text" },
  chauhaddiEast: { col: "chauhaddi_east", type: "text" },
  chauhaddi_east: { col: "chauhaddi_east", type: "text" },
  Chauhaddi_East: { col: "chauhaddi_east", type: "text" },
  chauhaddiWest: { col: "chauhaddi_west", type: "text" },
  chauhaddi_west: { col: "chauhaddi_west", type: "text" },
  Chauhaddi_West: { col: "chauhaddi_west", type: "text" },
  khataKhesra: { col: "khata_khesra", type: "text" },
  khata_khesra: { col: "khata_khesra", type: "text" },
  Khata_Khesra: { col: "khata_khesra", type: "text" },
  detailsFilled: { col: "details_filled", type: "bool" },
  details_filled: { col: "details_filled", type: "bool" },
  Details_Filled: { col: "details_filled", type: "bool" },
  dataFilledBy: { col: "data_filled_by", type: "text" },
  data_filled_by: { col: "data_filled_by", type: "text" },
  Data_Filled_By: { col: "data_filled_by", type: "text" },
  dataFilledAt: { col: "data_filled_at", type: "text" },
  data_filled_at: { col: "data_filled_at", type: "text" },
  Data_Filled_At: { col: "data_filled_at", type: "text" },
  sanctionExported: { col: "sanction_exported", type: "bool" },
  sanction_exported: { col: "sanction_exported", type: "bool" },
  Sanction_Exported: { col: "sanction_exported", type: "bool" },
  rejectionExported: { col: "rejection_exported", type: "bool" },
  rejection_exported: { col: "rejection_exported", type: "bool" },
  Rejection_Exported: { col: "rejection_exported", type: "bool" },
  sentToDrda: { col: "sent_to_drda", type: "bool" },
  sent_to_drda: { col: "sent_to_drda", type: "bool" },
  Sent_To_DRDA: { col: "sent_to_drda", type: "bool" },
  drdaSentDate: { col: "drda_sent_date", type: "text" },
  drda_sent_date: { col: "drda_sent_date", type: "text" },
  DRDA_Sent_Date: { col: "drda_sent_date", type: "text" },
  drdaSentBy: { col: "drda_sent_by", type: "text" },
  drda_sent_by: { col: "drda_sent_by", type: "text" },
  DRDA_Sent_By: { col: "drda_sent_by", type: "text" },
  holdFromDrda: { col: "hold_from_drda", type: "bool" },
  hold_from_drda: { col: "hold_from_drda", type: "bool" },
  Hold_From_DRDA: { col: "hold_from_drda", type: "bool" },
  holdReason: { col: "hold_reason", type: "text" },
  hold_reason: { col: "hold_reason", type: "text" },
  Hold_Reason: { col: "hold_reason", type: "text" },
  holdDate: { col: "hold_date", type: "text" },
  hold_date: { col: "hold_date", type: "text" },
  Hold_Date: { col: "hold_date", type: "text" },
  districtSanctioned: { col: "district_sanctioned", type: "bool" },
  district_sanctioned: { col: "district_sanctioned", type: "bool" },
  District_Sanctioned: { col: "district_sanctioned", type: "bool" },
  eligSanctionNote: { col: "elig_sanction_note", type: "text" },
  elig_sanction_note: { col: "elig_sanction_note", type: "text" },
  Eligible_For_Sanction: { col: "elig_sanction_note", type: "text" },
  geoTagged: { col: "geo_tagged", type: "text" },
  geo_tagged: { col: "geo_tagged", type: "text" },
  Geo_Tagged: { col: "geo_tagged", type: "text" },
  jcMappedVerified: { col: "jc_mapped_verified", type: "text" },
  jc_mapped_verified: { col: "jc_mapped_verified", type: "text" },
  JC_Mapped_Verified: { col: "jc_mapped_verified", type: "text" },
  aadhaarSeeding: { col: "aadhaar_seeding", type: "text" },
  aadhaar_seeding: { col: "aadhaar_seeding", type: "text" },
  Aadhaar_Seeding: { col: "aadhaar_seeding", type: "text" },
  aadhaarVbgramg: { col: "aadhaar_vbgramg", type: "text" },
  aadhaar_vbgramg: { col: "aadhaar_vbgramg", type: "text" },
  Aadhaar_VBGRAMG: { col: "aadhaar_vbgramg", type: "text" },
  aadhaarNotDup1: { col: "aadhaar_not_dup1", type: "text" },
  aadhaar_not_dup1: { col: "aadhaar_not_dup1", type: "text" },
  Aadhaar_Not_Dup1: { col: "aadhaar_not_dup1", type: "text" },
  aadhaarNotDup2: { col: "aadhaar_not_dup2", type: "text" },
  aadhaar_not_dup2: { col: "aadhaar_not_dup2", type: "text" },
  Aadhaar_Not_Dup2: { col: "aadhaar_not_dup2", type: "text" },
  eKycDone: { col: "ekyc_done", type: "text" },
  ekyc_done: { col: "ekyc_done", type: "text" },
  eKYC_Done: { col: "ekyc_done", type: "text" },
  aiValidation: { col: "ai_validation", type: "text" },
  ai_validation: { col: "ai_validation", type: "text" },
  AI_Validation: { col: "ai_validation", type: "text" },
  greenRedStatus: { col: "green_red_status", type: "text" },
  green_red_status: { col: "green_red_status", type: "text" },
  Green_Red_Status: { col: "green_red_status", type: "text" },
  editCount: { col: "edit_count", type: "int" },
  edit_count: { col: "edit_count", type: "int" },
  Edit_Count: { col: "edit_count", type: "int" },
  activityLog: { col: "activity_log", type: "json_array" },
  activity_log: { col: "activity_log", type: "json_array" },
  Activity_Log: { col: "activity_log", type: "json_array" },
};

function uuidv7() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const now = BigInt(Date.now());
  bytes[0] = Number((now >> 40n) & 0xffn);
  bytes[1] = Number((now >> 32n) & 0xffn);
  bytes[2] = Number((now >> 24n) & 0xffn);
  bytes[3] = Number((now >> 16n) & 0xffn);
  bytes[4] = Number((now >> 8n) & 0xffn);
  bytes[5] = Number(now & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getAllowedOrigins(env) {
  const origins = new Set([DEFAULT_ALLOWED_ORIGIN]);
  if (env && typeof env.ALLOWED_ORIGIN === "string") {
    for (const part of env.ALLOWED_ORIGIN.split(",")) {
      const cleaned = part.trim().replace(/\/+$/, "");
      if (cleaned) origins.add(cleaned);
    }
  }
  return origins;
}

function buildHeaders(request, env, extraHeaders = {}) {
  const allowed = getAllowedOrigins(env);
  const reqOrigin = (request.headers.get("Origin") || "").trim().replace(/\/+$/, "");
  const allowOrigin = reqOrigin && allowed.has(reqOrigin) ? reqOrigin : DEFAULT_ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Vary: "Origin",
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  };
}

function jsonResponse(request, env, payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildHeaders(request, env),
  });
}

function errorResponse(request, env, message, status = 400) {
  return jsonResponse(request, env, { ok: false, error: message }, status);
}

function isOriginAllowedForMutation(request, env) {
  const origin = (request.headers.get("Origin") || "").trim().replace(/\/+$/, "");
  if (!origin) return true;
  return getAllowedOrigins(env).has(origin);
}

function asText(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function asBoolInt(val) {
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "number") return val !== 0 ? 1 : 0;
  const s = asText(val).toLowerCase();
  return s === "1" || s === "true" || s === "yes" ? 1 : 0;
}

function asInt(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function normalizeStatus(raw) {
  const s = asText(raw).toUpperCase();
  if (!s || s === "PENDING" || s === "लंबित" || s === "P") return "pending";
  if (s === "ELIGIBLE" || s === "योग्य" || s === "पात्र" || s === "E" || s === "YES") {
    return "eligible";
  }
  if (s === "INELIGIBLE" || s === "अयोग्य" || s === "अपात्र" || s === "I" || s === "NO") {
    return "ineligible";
  }
  if (s.includes("MIGRAT") || s.includes("पलायन") || s === "M" || s === "TEMPMIGRATED") {
    return "migrated";
  }
  return "pending";
}

function normalizePanchayat(raw) {
  return asText(raw).toUpperCase();
}

function normalizeActivityLog(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  const clean = list
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({
      by: asText(entry.by),
      at: asText(entry.at),
      action: asText(entry.action),
    }));
  return JSON.stringify(clean.length > 50 ? clean.slice(-50) : clean);
}

function pickField(raw, keys) {
  for (const k of keys) {
    if (raw[k] !== undefined && raw[k] !== null && raw[k] !== "") {
      return raw[k];
    }
  }
  return "";
}

function rowToBeneficiary(row) {
  let activityLog = [];
  if (row.activity_log) {
    try {
      const parsed = JSON.parse(row.activity_log);
      if (Array.isArray(parsed)) activityLog = parsed;
    } catch {
      activityLog = [];
    }
  }
  return {
    _fbKey: row.id,
    _origPanchayat: row.orig_panchayat || "",
    id: row.id,
    regNo: row.reg_no || row.id,
    name: row.name || "",
    father: row.father || "",
    panchayat: row.panchayat || "",
    village: row.village || "",
    category: row.category || "",
    jobCard: row.job_card || "",
    mobile: row.mobile || "",
    status: row.status || "pending",
    rejectionReason: row.rejection_reason || "",
    remarks: row.remarks || "",
    verifiedDate: row.verified_date || "",
    updatedBy: row.updated_by || "",
    updatedTime: row.updated_time || "",
    sahayakName: row.sahayak_name || "",
    priorityOrder: row.priority_order || "",
    aadhaarNo: row.aadhaar_no || "",
    chauhaddiNorth: row.chauhaddi_north || "",
    chauhaddiSouth: row.chauhaddi_south || "",
    chauhaddiEast: row.chauhaddi_east || "",
    chauhaddiWest: row.chauhaddi_west || "",
    khataKhesra: row.khata_khesra || "",
    detailsFilled: row.details_filled === 1,
    dataFilledBy: row.data_filled_by || "",
    dataFilledAt: row.data_filled_at || "",
    sanctionExported: row.sanction_exported === 1,
    rejectionExported: row.rejection_exported === 1,
    sentToDrda: row.sent_to_drda === 1,
    drdaSentDate: row.drda_sent_date || "",
    drdaSentBy: row.drda_sent_by || "",
    holdFromDrda: row.hold_from_drda === 1,
    holdReason: row.hold_reason || "",
    holdDate: row.hold_date || "",
    districtSanctioned: row.district_sanctioned === 1,
    eligSanctionNote: row.elig_sanction_note || "",
    geoTagged: row.geo_tagged || "",
    jcMappedVerified: row.jc_mapped_verified || "",
    aadhaarSeeding: row.aadhaar_seeding || "",
    aadhaarVbgramg: row.aadhaar_vbgramg || "",
    aadhaarNotDup1: row.aadhaar_not_dup1 || "",
    aadhaarNotDup2: row.aadhaar_not_dup2 || "",
    eKycDone: row.ekyc_done || "",
    aiValidation: row.ai_validation || "",
    greenRedStatus: row.green_red_status || "",
    editCount: Number(row.edit_count || 0),
    activityLog,
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || "",
  };
}

function normalizeRecordToBindValues(raw, nowIso) {
  if (!raw || typeof raw !== "object") return null;
  const regNo = asText(pickField(raw, ["regNo", "reg_no", "Registration_ID", "registrationNo"]));
  const id = asText(pickField(raw, ["id", "_fbKey"])) || regNo || uuidv7();
  if (!id) return null;

  const origPanchayat = asText(
    pickField(raw, ["_origPanchayat", "orig_panchayat", "panchayat", "Panchayat"]),
  );
  const panchayat = normalizePanchayat(pickField(raw, ["panchayat", "Panchayat", "gp"]));
  const status = normalizeStatus(pickField(raw, ["status", "Verification_Status"]));

  return [
    id,
    origPanchayat,
    regNo || id,
    asText(pickField(raw, ["name", "Beneficiary_Name"])),
    asText(pickField(raw, ["father", "Father_Husband_Name"])),
    panchayat,
    asText(pickField(raw, ["village", "Village_Ward"])),
    asText(pickField(raw, ["category", "Category"])),
    asText(pickField(raw, ["jobCard", "job_card", "Job_Card_No"])).toUpperCase(),
    asText(pickField(raw, ["mobile", "Mobile_No"])),
    status,
    asText(pickField(raw, ["rejectionReason", "rejection_reason", "Rejection_Reason"])),
    asText(pickField(raw, ["remarks", "Remarks"])),
    asText(pickField(raw, ["verifiedDate", "verified_date", "Inspection_Date"])),
    asText(pickField(raw, ["updatedBy", "updated_by", "Updated_By"])),
    asText(pickField(raw, ["updatedTime", "updated_time", "Last_Updated"])),
    asText(pickField(raw, ["sahayakName", "sahayak_name", "Sahayak_Name"])),
    asText(pickField(raw, ["priorityOrder", "priority_order", "Priority_Order"])),
    asText(pickField(raw, ["aadhaarNo", "aadhaar_no", "Aadhaar_No"])),
    asText(pickField(raw, ["chauhaddiNorth", "chauhaddi_north", "Chauhaddi_North"])),
    asText(pickField(raw, ["chauhaddiSouth", "chauhaddi_south", "Chauhaddi_South"])),
    asText(pickField(raw, ["chauhaddiEast", "chauhaddi_east", "Chauhaddi_East"])),
    asText(pickField(raw, ["chauhaddiWest", "chauhaddi_west", "Chauhaddi_West"])),
    asText(pickField(raw, ["khataKhesra", "khata_khesra", "Khata_Khesra"])),
    asBoolInt(pickField(raw, ["detailsFilled", "details_filled", "Details_Filled"])),
    asText(pickField(raw, ["dataFilledBy", "data_filled_by", "Data_Filled_By"])),
    asText(pickField(raw, ["dataFilledAt", "data_filled_at", "Data_Filled_At"])),
    asBoolInt(pickField(raw, ["sanctionExported", "sanction_exported", "Sanction_Exported"])),
    asBoolInt(pickField(raw, ["rejectionExported", "rejection_exported", "Rejection_Exported"])),
    asBoolInt(pickField(raw, ["sentToDrda", "sent_to_drda", "Sent_To_DRDA"])),
    asText(pickField(raw, ["drdaSentDate", "drda_sent_date", "DRDA_Sent_Date"])),
    asText(pickField(raw, ["drdaSentBy", "drda_sent_by", "DRDA_Sent_By"])),
    asBoolInt(pickField(raw, ["holdFromDrda", "hold_from_drda", "Hold_From_DRDA"])),
    asText(pickField(raw, ["holdReason", "hold_reason", "Hold_Reason"])),
    asText(pickField(raw, ["holdDate", "hold_date", "Hold_Date"])),
    asBoolInt(pickField(raw, ["districtSanctioned", "district_sanctioned", "District_Sanctioned"])),
    asText(pickField(raw, ["eligSanctionNote", "elig_sanction_note", "Eligible_For_Sanction"])),
    asText(pickField(raw, ["geoTagged", "geo_tagged", "Geo_Tagged"])),
    asText(pickField(raw, ["jcMappedVerified", "jc_mapped_verified", "JC_Mapped_Verified"])),
    asText(pickField(raw, ["aadhaarSeeding", "aadhaar_seeding", "Aadhaar_Seeding"])),
    asText(pickField(raw, ["aadhaarVbgramg", "aadhaar_vbgramg", "Aadhaar_VBGRAMG"])),
    asText(pickField(raw, ["aadhaarNotDup1", "aadhaar_not_dup1", "Aadhaar_Not_Dup1"])),
    asText(pickField(raw, ["aadhaarNotDup2", "aadhaar_not_dup2", "Aadhaar_Not_Dup2"])),
    asText(pickField(raw, ["eKycDone", "ekyc_done", "eKYC_Done"])),
    asText(pickField(raw, ["aiValidation", "ai_validation", "AI_Validation"])),
    asText(pickField(raw, ["greenRedStatus", "green_red_status", "Green_Red_Status"])),
    asInt(pickField(raw, ["editCount", "edit_count", "Edit_Count"])),
    normalizeActivityLog(pickField(raw, ["activityLog", "activity_log", "Activity_Log"])),
    nowIso,
  ];
}

async function readJsonBody(request) {
  const lenHeader = request.headers.get("Content-Length");
  if (lenHeader && Number(lenHeader) > MAX_JSON_BODY_BYTES) {
    return { error: "Payload too large (max 2 MB)", status: 413 };
  }
  const text = await request.text();
  if (text.length > MAX_JSON_BODY_BYTES) {
    return { error: "Payload too large (max 2 MB)", status: 413 };
  }
  if (!text.trim()) {
    return { data: {} };
  }
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { error: "Invalid JSON body", status: 400 };
  }
}

function parsePanchayatFilter(url) {
  const rawValues = url.searchParams.getAll("panchayat");
  const out = [];
  for (const raw of rawValues) {
    for (const part of raw.split(",")) {
      const cleaned = normalizePanchayat(part);
      if (cleaned && cleaned !== "ALL") {
        out.push(cleaned);
      }
    }
  }
  return Array.from(new Set(out));
}

async function handleGetBeneficiaries(request, env, url) {
  const panchayats = parsePanchayatFilter(url);
  const statusParam = url.searchParams.get("status");
  const afterId = (url.searchParams.get("after_id") || "").trim();
  const limitRaw = Number(url.searchParams.get("limit") || MAX_PAGE_LIMIT);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(MAX_PAGE_LIMIT, Math.trunc(limitRaw)))
    : MAX_PAGE_LIMIT;

  const whereClauses = [];
  const bindings = [];

  if (panchayats.length === 1) {
    whereClauses.push("panchayat = ?");
    bindings.push(panchayats[0]);
  } else if (panchayats.length > 1) {
    const placeholders = panchayats.map(() => "?").join(", ");
    whereClauses.push(`panchayat IN (${placeholders})`);
    bindings.push(...panchayats);
  }

  if (statusParam && statusParam.trim().toUpperCase() !== "ALL") {
    whereClauses.push("status = ?");
    bindings.push(normalizeStatus(statusParam));
  }

  if (afterId) {
    whereClauses.push("id > ?");
    bindings.push(afterId);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const sql = `SELECT ${BENEFICIARY_SELECT_COLUMNS} FROM beneficiaries ${whereSql} ORDER BY id ASC LIMIT ?`;
  bindings.push(limit + 1);

  const result = await env.DB.prepare(sql)
    .bind(...bindings)
    .all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const records = pageRows.map(rowToBeneficiary);
  const nextCursor = hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].id : null;

  return jsonResponse(request, env, {
    ok: true,
    records,
    count: records.length,
    has_more: hasMore,
    next_cursor: nextCursor,
  });
}

async function handleBulkUpsert(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);

  const body = parsed.data;
  const rawList = Array.isArray(body)
    ? body
    : Array.isArray(body?.records)
      ? body.records
      : Array.isArray(body?.beneficiaries)
        ? body.beneficiaries
        : null;

  if (!rawList) {
    return errorResponse(request, env, "Expected array or { records: [...] } payload", 400);
  }
  if (rawList.length === 0) {
    return jsonResponse(request, env, { ok: true, upserted: 0, skipped: 0 });
  }

  const nowIso = new Date().toISOString();
  const statements = [];
  let skipped = 0;

  for (const item of rawList) {
    const binds = normalizeRecordToBindValues(item, nowIso);
    if (!binds) {
      skipped++;
      continue;
    }
    statements.push(env.DB.prepare(UPSERT_BENEFICIARY_SQL).bind(...binds));
  }

  let upserted = 0;
  for (let i = 0; i < statements.length; i += D1_BATCH_CHUNK) {
    const chunk = statements.slice(i, i + D1_BATCH_CHUNK);
    await env.DB.batch(chunk);
    upserted += chunk.length;
  }

  return jsonResponse(request, env, { ok: true, upserted, skipped });
}

async function handlePatchBeneficiary(request, env, id) {
  if (!id) return errorResponse(request, env, "Missing beneficiary id", 400);

  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);
  const body = parsed.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse(request, env, "Invalid PATCH payload", 400);
  }

  const setClauses = [];
  const binds = [];
  const seenCols = new Set();

  for (const [key, rawVal] of Object.entries(body)) {
    const spec = PATCH_FIELD_MAP[key];
    if (!spec || seenCols.has(spec.col)) continue;
    seenCols.add(spec.col);

    let value;
    if (spec.type === "bool") value = asBoolInt(rawVal);
    else if (spec.type === "int") value = asInt(rawVal);
    else if (spec.type === "status") value = normalizeStatus(rawVal);
    else if (spec.type === "panchayat") value = normalizePanchayat(rawVal);
    else if (spec.type === "upper") value = asText(rawVal).toUpperCase();
    else if (spec.type === "json_array") value = normalizeActivityLog(rawVal);
    else value = asText(rawVal);

    setClauses.push(`${spec.col} = ?`);
    binds.push(value);
  }

  if (setClauses.length === 0) {
    return errorResponse(request, env, "No valid updatable fields provided", 400);
  }

  const nowIso = new Date().toISOString();
  setClauses.push("updated_at = ?");
  binds.push(nowIso);
  binds.push(id);

  const sql = `UPDATE beneficiaries SET ${setClauses.join(", ")} WHERE id = ?`;
  const res = await env.DB.prepare(sql)
    .bind(...binds)
    .run();
  const changes = Number(res.meta?.changes || 0);

  if (changes === 0) {
    return errorResponse(request, env, `Beneficiary not found: ${id}`, 404);
  }

  const updatedRow = await env.DB.prepare(
    `SELECT ${BENEFICIARY_SELECT_COLUMNS} FROM beneficiaries WHERE id = ? LIMIT 1`,
  )
    .bind(id)
    .first();

  return jsonResponse(request, env, {
    ok: true,
    id,
    record: updatedRow ? rowToBeneficiary(updatedRow) : null,
  });
}

async function handleDeleteBeneficiary(request, env, id) {
  if (!id) return errorResponse(request, env, "Missing beneficiary id", 400);

  const res = await env.DB.prepare("DELETE FROM beneficiaries WHERE id = ?").bind(id).run();
  const deleted = Number(res.meta?.changes || 0);

  if (deleted === 0) {
    return errorResponse(request, env, `Beneficiary not found: ${id}`, 404);
  }

  return jsonResponse(request, env, { ok: true, id, deleted });
}

async function handleBulkDelete(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);
  const ids = Array.isArray(parsed.data?.ids)
    ? parsed.data.ids.map((x) => asText(x)).filter(Boolean)
    : [];
  if (ids.length === 0) {
    return jsonResponse(request, env, { ok: true, deleted: 0 });
  }

  const statements = ids.map((id) =>
    env.DB.prepare("DELETE FROM beneficiaries WHERE id = ?").bind(id),
  );
  let deleted = 0;
  for (let i = 0; i < statements.length; i += D1_BATCH_CHUNK) {
    const chunk = statements.slice(i, i + D1_BATCH_CHUNK);
    const results = await env.DB.batch(chunk);
    for (const r of results) deleted += Number(r.meta?.changes || 0);
  }

  return jsonResponse(request, env, { ok: true, deleted });
}

async function handleGetMeta(request, env) {
  const row = await env.DB.prepare(
    "SELECT value_json, updated_at FROM portal_meta WHERE key = ? LIMIT 1",
  )
    .bind("portal")
    .first();
  if (!row) {
    return jsonResponse(request, env, { ok: true, meta: null });
  }
  let meta = null;
  try {
    meta = JSON.parse(row.value_json);
  } catch {
    meta = null;
  }
  return jsonResponse(request, env, { ok: true, meta, updated_at: row.updated_at });
}

async function handlePatchMeta(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);
  const patch = parsed.data;
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return errorResponse(request, env, "Invalid meta payload", 400);
  }

  const existingRow = await env.DB.prepare(
    "SELECT value_json FROM portal_meta WHERE key = ? LIMIT 1",
  )
    .bind("portal")
    .first();
  let current = {};
  if (existingRow?.value_json) {
    try {
      const p = JSON.parse(existingRow.value_json);
      if (p && typeof p === "object" && !Array.isArray(p)) current = p;
    } catch {
      current = {};
    }
  }

  const nowIso = new Date().toISOString();
  const merged = { ...current, ...patch, updatedAt: Date.now() };
  await env.DB.prepare(
    "INSERT INTO portal_meta (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
  )
    .bind("portal", JSON.stringify(merged), nowIso)
    .run();

  return jsonResponse(request, env, { ok: true, meta: merged, updated_at: nowIso });
}

async function handleGetJcDirectory(request, env, url) {
  const panchayats = parsePanchayatFilter(url);
  const afterJc = (url.searchParams.get("after_jc") || "").trim().toUpperCase();
  const limitRaw = Number(url.searchParams.get("limit") || MAX_PAGE_LIMIT);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(MAX_PAGE_LIMIT, Math.trunc(limitRaw)))
    : MAX_PAGE_LIMIT;

  const whereClauses = [];
  const bindings = [];
  if (panchayats.length === 1) {
    whereClauses.push("panchayat = ?");
    bindings.push(panchayats[0]);
  } else if (panchayats.length > 1) {
    whereClauses.push(`panchayat IN (${panchayats.map(() => "?").join(", ")})`);
    bindings.push(...panchayats);
  }
  if (afterJc) {
    whereClauses.push("job_card > ?");
    bindings.push(afterJc);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  bindings.push(limit + 1);
  const result = await env.DB.prepare(
    `SELECT job_card, name, father, panchayat, village FROM jc_directory ${whereSql} ORDER BY job_card ASC LIMIT ?`,
  )
    .bind(...bindings)
    .all();

  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const entries = pageRows.map((r) => ({
    jobCard: r.job_card,
    name: r.name || "",
    father: r.father || "",
    panchayat: r.panchayat || "",
    village: r.village || "",
  }));

  return jsonResponse(request, env, {
    ok: true,
    entries,
    has_more: hasMore,
    next_cursor: hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].job_card : null,
  });
}

async function handleBulkJcDirectory(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);
  const list = Array.isArray(parsed.data)
    ? parsed.data
    : Array.isArray(parsed.data?.entries)
      ? parsed.data.entries
      : null;
  if (!list) return errorResponse(request, env, "Expected array or { entries: [...] }", 400);

  const nowIso = new Date().toISOString();
  const statements = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const jc = asText(item.jobCard || item.job_card).toUpperCase();
    if (!jc) continue;
    statements.push(
      env.DB.prepare(UPSERT_JC_SQL).bind(
        jc,
        asText(item.name),
        asText(item.father),
        normalizePanchayat(item.panchayat),
        asText(item.village),
        nowIso,
      ),
    );
  }

  let upserted = 0;
  for (let i = 0; i < statements.length; i += D1_BATCH_CHUNK) {
    const chunk = statements.slice(i, i + D1_BATCH_CHUNK);
    await env.DB.batch(chunk);
    upserted += chunk.length;
  }

  return jsonResponse(request, env, { ok: true, upserted });
}

async function handleGetSharedBatches(request, env) {
  const result = await env.DB.prepare(
    "SELECT mobile, label, ids_json, updated_at, updated_by FROM shared_batches ORDER BY updated_at DESC LIMIT 100",
  ).all();
  const batches = {};
  for (const row of result.results || []) {
    let ids = [];
    try {
      const parsedIds = JSON.parse(row.ids_json);
      if (Array.isArray(parsedIds)) ids = parsedIds;
    } catch {
      ids = [];
    }
    batches[row.mobile] = {
      mobile: row.mobile,
      label: row.label || row.mobile,
      ids,
      updatedAt: Number(row.updated_at || 0),
      updatedBy: row.updated_by || "",
    };
  }
  return jsonResponse(request, env, { ok: true, batches });
}

async function handlePutSharedBatch(request, env, mobile) {
  const digits = asText(mobile).replace(/\D/g, "");
  if (digits.length !== 10) {
    return errorResponse(request, env, "Valid 10-digit mobile number required", 400);
  }
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);
  const body = parsed.data || {};
  const ids = Array.isArray(body.ids) ? body.ids.map((x) => asText(x)).filter(Boolean) : [];
  const label = asText(body.label) || digits;
  const updatedAt = Number(body.updatedAt) || Date.now();
  const updatedBy = asText(body.updatedBy);

  await env.DB.prepare(
    "INSERT INTO shared_batches (mobile, label, ids_json, updated_at, updated_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT(mobile) DO UPDATE SET label = excluded.label, ids_json = excluded.ids_json, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
  )
    .bind(digits, label, JSON.stringify(ids), updatedAt, updatedBy)
    .run();

  return jsonResponse(request, env, {
    ok: true,
    batch: { mobile: digits, label, ids, updatedAt, updatedBy },
  });
}

export default {
  async fetch(request, env) {
    const method = request.method.toUpperCase();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: buildHeaders(request, env) });
    }

    if (["POST", "PATCH", "PUT", "DELETE"].includes(method)) {
      if (!isOriginAllowedForMutation(request, env)) {
        return errorResponse(request, env, "Origin not allowed", 403);
      }
    }

    if (!env.DB) {
      return errorResponse(request, env, "D1 binding 'DB' is not configured", 500);
    }

    try {
      if (pathname === "/api/health" && method === "GET") {
        const countRow = await env.DB.prepare(
          "SELECT COUNT(id) AS total FROM beneficiaries",
        ).first();
        return jsonResponse(request, env, {
          ok: true,
          service: "pmayg-api",
          database: "khizarsarai-pmayg-db",
          total: Number(countRow?.total || 0),
        });
      }

      if (pathname === "/api/beneficiaries" && method === "GET") {
        return await handleGetBeneficiaries(request, env, url);
      }

      if (pathname === "/api/beneficiaries/bulk" && method === "POST") {
        return await handleBulkUpsert(request, env);
      }

      if (pathname === "/api/beneficiaries/bulk-delete" && method === "POST") {
        return await handleBulkDelete(request, env);
      }

      const benMatch = pathname.match(/^\/api\/beneficiaries\/([^/]+)$/);
      if (benMatch) {
        const id = decodeURIComponent(benMatch[1]);
        if (method === "PATCH" || method === "PUT") {
          return await handlePatchBeneficiary(request, env, id);
        }
        if (method === "DELETE") {
          return await handleDeleteBeneficiary(request, env, id);
        }
      }

      if (pathname === "/api/meta") {
        if (method === "GET") return await handleGetMeta(request, env);
        if (method === "PATCH" || method === "PUT" || method === "POST") {
          return await handlePatchMeta(request, env);
        }
      }

      if (pathname === "/api/jc-directory" && method === "GET") {
        return await handleGetJcDirectory(request, env, url);
      }

      if (pathname === "/api/jc-directory/bulk" && method === "POST") {
        return await handleBulkJcDirectory(request, env);
      }

      if (pathname === "/api/shared-batches" && method === "GET") {
        return await handleGetSharedBatches(request, env);
      }

      const batchMatch = pathname.match(/^\/api\/shared-batches\/([^/]+)$/);
      if (batchMatch && (method === "PUT" || method === "POST")) {
        return await handlePutSharedBatch(request, env, decodeURIComponent(batchMatch[1]));
      }

      return errorResponse(request, env, `Route not found: ${method} ${pathname}`, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Internal server error";
      console.error("Worker error:", msg);
      return errorResponse(request, env, msg, 500);
    }
  },
};

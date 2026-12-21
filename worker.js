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

const UPSERT_BENEFICIARY_REPLACE_SQL = `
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

// Non-destructive upsert used by default on POST /api/beneficiaries/bulk so Excel/partial
// uploads NEVER wipe existing status, DRDA, sanction, Hold, rejection, Aadhaar, job card,
// chauhaddi, remarks, or verified date columns with blank/pending/0 values.
const UPSERT_BENEFICIARY_MERGE_SQL = `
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
  orig_panchayat = CASE WHEN excluded.orig_panchayat != '' THEN excluded.orig_panchayat ELSE beneficiaries.orig_panchayat END,
  reg_no = CASE WHEN excluded.reg_no != '' THEN excluded.reg_no ELSE beneficiaries.reg_no END,
  name = CASE WHEN excluded.name != '' THEN excluded.name ELSE beneficiaries.name END,
  father = CASE WHEN excluded.father != '' THEN excluded.father ELSE beneficiaries.father END,
  panchayat = CASE WHEN excluded.panchayat != '' AND excluded.panchayat != 'OTHER' THEN excluded.panchayat ELSE beneficiaries.panchayat END,
  village = CASE WHEN excluded.village != '' THEN excluded.village ELSE beneficiaries.village END,
  category = CASE WHEN excluded.category != '' THEN excluded.category ELSE beneficiaries.category END,
  job_card = CASE WHEN excluded.job_card != '' THEN excluded.job_card ELSE beneficiaries.job_card END,
  mobile = CASE WHEN excluded.mobile != '' THEN excluded.mobile ELSE beneficiaries.mobile END,
  status = CASE
    WHEN excluded.status != 'pending' THEN excluded.status
    WHEN excluded.district_sanctioned = 1 AND beneficiaries.status = 'pending' THEN 'eligible'
    ELSE beneficiaries.status
  END,
  rejection_reason = CASE WHEN excluded.rejection_reason != '' THEN excluded.rejection_reason ELSE beneficiaries.rejection_reason END,
  remarks = CASE WHEN excluded.remarks != '' THEN excluded.remarks ELSE beneficiaries.remarks END,
  verified_date = CASE WHEN excluded.verified_date != '' THEN excluded.verified_date ELSE beneficiaries.verified_date END,
  updated_by = CASE WHEN excluded.updated_by != '' THEN excluded.updated_by ELSE beneficiaries.updated_by END,
  updated_time = CASE WHEN excluded.updated_time != '' THEN excluded.updated_time ELSE beneficiaries.updated_time END,
  sahayak_name = CASE WHEN excluded.sahayak_name != '' THEN excluded.sahayak_name ELSE beneficiaries.sahayak_name END,
  priority_order = CASE WHEN excluded.priority_order != '' THEN excluded.priority_order ELSE beneficiaries.priority_order END,
  aadhaar_no = CASE WHEN excluded.aadhaar_no != '' THEN excluded.aadhaar_no ELSE beneficiaries.aadhaar_no END,
  chauhaddi_north = CASE WHEN excluded.chauhaddi_north != '' THEN excluded.chauhaddi_north ELSE beneficiaries.chauhaddi_north END,
  chauhaddi_south = CASE WHEN excluded.chauhaddi_south != '' THEN excluded.chauhaddi_south ELSE beneficiaries.chauhaddi_south END,
  chauhaddi_east = CASE WHEN excluded.chauhaddi_east != '' THEN excluded.chauhaddi_east ELSE beneficiaries.chauhaddi_east END,
  chauhaddi_west = CASE WHEN excluded.chauhaddi_west != '' THEN excluded.chauhaddi_west ELSE beneficiaries.chauhaddi_west END,
  khata_khesra = CASE WHEN excluded.khata_khesra != '' THEN excluded.khata_khesra ELSE beneficiaries.khata_khesra END,
  details_filled = MAX(beneficiaries.details_filled, excluded.details_filled),
  data_filled_by = CASE WHEN excluded.data_filled_by != '' THEN excluded.data_filled_by ELSE beneficiaries.data_filled_by END,
  data_filled_at = CASE WHEN excluded.data_filled_at != '' THEN excluded.data_filled_at ELSE beneficiaries.data_filled_at END,
  sanction_exported = MAX(beneficiaries.sanction_exported, excluded.sanction_exported),
  rejection_exported = MAX(beneficiaries.rejection_exported, excluded.rejection_exported),
  sent_to_drda = MAX(beneficiaries.sent_to_drda, excluded.sent_to_drda, excluded.district_sanctioned),
  drda_sent_date = CASE WHEN excluded.drda_sent_date != '' THEN excluded.drda_sent_date ELSE beneficiaries.drda_sent_date END,
  drda_sent_by = CASE WHEN excluded.drda_sent_by != '' THEN excluded.drda_sent_by ELSE beneficiaries.drda_sent_by END,
  hold_from_drda = CASE
    WHEN MAX(beneficiaries.district_sanctioned, excluded.district_sanctioned, beneficiaries.sent_to_drda, excluded.sent_to_drda) = 1 THEN 0
    ELSE MAX(beneficiaries.hold_from_drda, excluded.hold_from_drda)
  END,
  hold_reason = CASE WHEN excluded.hold_reason != '' THEN excluded.hold_reason ELSE beneficiaries.hold_reason END,
  hold_date = CASE WHEN excluded.hold_date != '' THEN excluded.hold_date ELSE beneficiaries.hold_date END,
  district_sanctioned = MAX(beneficiaries.district_sanctioned, excluded.district_sanctioned),
  elig_sanction_note = CASE WHEN excluded.elig_sanction_note != '' THEN excluded.elig_sanction_note ELSE beneficiaries.elig_sanction_note END,
  geo_tagged = CASE WHEN excluded.geo_tagged != '' THEN excluded.geo_tagged ELSE beneficiaries.geo_tagged END,
  jc_mapped_verified = CASE WHEN excluded.jc_mapped_verified != '' THEN excluded.jc_mapped_verified ELSE beneficiaries.jc_mapped_verified END,
  aadhaar_seeding = CASE WHEN excluded.aadhaar_seeding != '' THEN excluded.aadhaar_seeding ELSE beneficiaries.aadhaar_seeding END,
  aadhaar_vbgramg = CASE WHEN excluded.aadhaar_vbgramg != '' THEN excluded.aadhaar_vbgramg ELSE beneficiaries.aadhaar_vbgramg END,
  aadhaar_not_dup1 = CASE WHEN excluded.aadhaar_not_dup1 != '' THEN excluded.aadhaar_not_dup1 ELSE beneficiaries.aadhaar_not_dup1 END,
  aadhaar_not_dup2 = CASE WHEN excluded.aadhaar_not_dup2 != '' THEN excluded.aadhaar_not_dup2 ELSE beneficiaries.aadhaar_not_dup2 END,
  ekyc_done = CASE WHEN excluded.ekyc_done != '' THEN excluded.ekyc_done ELSE beneficiaries.ekyc_done END,
  ai_validation = CASE WHEN excluded.ai_validation != '' THEN excluded.ai_validation ELSE beneficiaries.ai_validation END,
  green_red_status = CASE WHEN excluded.green_red_status != '' THEN excluded.green_red_status ELSE beneficiaries.green_red_status END,
  edit_count = MAX(beneficiaries.edit_count, excluded.edit_count),
  activity_log = CASE WHEN excluded.activity_log != '[]' THEN excluded.activity_log ELSE beneficiaries.activity_log END,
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
  return s === "1" ||
    s === "true" ||
    s === "yes" ||
    s === "y" ||
    s === "हाँ" ||
    s === "हां" ||
    s === "ha" ||
    s === "haan" ||
    s === "checked" ||
    s === "on"
    ? 1
    : 0;
}

function asInt(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function isHoldStatusText(raw) {
  const s = asText(raw).replace(/\s+/g, " ").toUpperCase();
  return s === "HOLD" || s === "ON HOLD" || s === "रोका गया" || s.includes("HOLD /");
}

function normalizeStatus(raw) {
  const s = asText(raw).replace(/\s+/g, " ").toUpperCase();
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

function normalizePanchayat(raw) {
  return asText(raw).toUpperCase();
}

function parseActivityList(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === "object") return Object.values(parsed);
    } catch {
      return [];
    }
  }
  if (raw && typeof raw === "object") {
    return Object.values(raw);
  }
  return [];
}

function normalizeActivityLog(raw) {
  const list = parseActivityList(raw);
  const clean = list
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({
      by: asText(entry.by),
      at: asText(entry.at),
      action: asText(entry.action),
    }))
    .filter((entry) => entry.by || entry.at || entry.action);
  return JSON.stringify(clean.length > 50 ? clean.slice(-50) : clean);
}

function mergeActivityLogJson(existingJson, incomingJson) {
  const a = parseActivityList(existingJson);
  const b = parseActivityList(incomingJson);
  if (a.length === 0) return incomingJson;
  if (b.length === 0) return existingJson;
  const seen = new Set();
  const merged = [];
  for (const entry of [...a, ...b]) {
    if (!entry || typeof entry !== "object") continue;
    const item = {
      by: asText(entry.by),
      at: asText(entry.at),
      action: asText(entry.action),
    };
    if (!item.by && !item.at && !item.action) continue;
    const key = `${item.at}|${item.by}|${item.action}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return JSON.stringify(merged.length > 50 ? merged.slice(-50) : merged);
}

function buildLowerFieldMap(raw) {
  const lower = Object.create(null);
  for (const key of Object.keys(raw)) {
    lower[key.toLowerCase().replace(/[\s_.\-/()]+/g, "")] = raw[key];
  }
  return lower;
}

function pickField(raw, keys, lowerMap) {
  for (const k of keys) {
    const val = raw[k];
    if (val !== undefined && val !== null && val !== "") {
      return val;
    }
  }
  const map = lowerMap || buildLowerFieldMap(raw);
  for (const k of keys) {
    const normK = k.toLowerCase().replace(/[\s_.\-/()]+/g, "");
    const val = map[normK];
    if (val !== undefined && val !== null && val !== "") {
      return val;
    }
  }
  return "";
}

function pickBoolInt(raw, keys, lowerMap) {
  const map = lowerMap || buildLowerFieldMap(raw);
  for (const k of keys) {
    if (raw[k] !== undefined && raw[k] !== null && raw[k] !== "") {
      if (asBoolInt(raw[k]) === 1) return 1;
    }
    const normK = k.toLowerCase().replace(/[\s_.\-/()]+/g, "");
    if (map[normK] !== undefined && map[normK] !== null && map[normK] !== "") {
      if (asBoolInt(map[normK]) === 1) return 1;
    }
  }
  return 0;
}

function isAlreadySanctionedRaw(raw, lowerMap) {
  const text = [
    pickField(raw, ["Eligible_For_Sanction", "eligSanctionNote", "elig_sanction_note"], lowerMap),
    pickField(raw, ["Sanction_Status", "sanctionStatus"], lowerMap),
    pickField(raw, ["Sanctioned", "Order_No"], lowerMap),
    pickField(raw, ["Remarks", "remarks"], lowerMap),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    /already\s*sanctioned|sanction\s*order|order\s*generated|sanctioned\s*by|जिला\s*स्वीकृत|स्वीकृत\s*हो\s*चुका/i.test(
      text,
    ) && !/not\s*sanctioned|pending|unapproved|अस्वीकृत|लंबित/i.test(text)
  );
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

function normalizeRecordToBindValues(raw, nowIso, resolvedIdOverride = "") {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const lowerMap = buildLowerFieldMap(raw);
  const regNo = asText(
    pickField(
      raw,
      [
        "Registration_ID",
        "regNo",
        "reg_no",
        "registrationNo",
        "registration_no",
        "registrationId",
        "bhId",
        "bh_id",
        "awaasId",
        "awaasplusId",
        "beneficiaryId",
        "reg",
        "पंजीकरण संख्या",
        "पंजीकरण सं.",
      ],
      lowerMap,
    ),
  );
  const rawId = asText(pickField(raw, ["id", "_fbKey"], lowerMap));
  const id = asText(resolvedIdOverride) || rawId || regNo || uuidv7();
  if (!id) return null;

  const origPanchayat = asText(
    pickField(
      raw,
      ["_origPanchayat", "orig_panchayat", "panchayat", "Panchayat", "gp", "gramPanchayat"],
      lowerMap,
    ),
  );
  const panchayat = normalizePanchayat(
    pickField(
      raw,
      ["panchayat", "Panchayat", "gp", "gramPanchayat", "gram_panchayat", "panchayatName", "पंचायत"],
      lowerMap,
    ),
  );
  const rawStatusVal = pickField(
    raw,
    ["Verification_Status", "status", "verificationStatus", "verification_status", "st", "स्थिति"],
    lowerMap,
  );
  const status = normalizeStatus(rawStatusVal);
  const holdFlag =
    pickBoolInt(raw, ["Hold_From_DRDA", "holdFromDrda", "hold_from_drda"], lowerMap) ||
    (isHoldStatusText(rawStatusVal) ? 1 : 0);
  const districtSanctionedFlag =
    pickBoolInt(
      raw,
      ["District_Sanctioned", "districtSanctioned", "district_sanctioned"],
      lowerMap,
    ) || (isAlreadySanctionedRaw(raw, lowerMap) ? 1 : 0);
  const sentToDrdaFlag = pickBoolInt(raw, ["Sent_To_DRDA", "sentToDrda", "sent_to_drda"], lowerMap);

  return [
    id,
    origPanchayat,
    regNo || id,
    asText(
      pickField(
        raw,
        [
          "Beneficiary_Name",
          "name",
          "beneficiaryName",
          "beneficiary_name",
          "applicantName",
          "labhukName",
          "headName",
          "ben",
          "लाभुक का नाम",
          "नाम",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Father_Husband_Name",
          "father",
          "fatherName",
          "father_name",
          "husbandName",
          "fatherHusband",
          "father_husband",
          "fh",
          "पिता/पति का नाम",
          "पिता का नाम",
        ],
        lowerMap,
      ),
    ),
    panchayat,
    asText(
      pickField(
        raw,
        [
          "Village_Ward",
          "village",
          "villageName",
          "village_name",
          "gram",
          "ward",
          "tola",
          "vil",
          "ग्राम / वार्ड",
          "ग्राम",
          "गाँव",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(raw, ["Category", "category", "cat", "caste", "koti", "कोटि", "जाति"], lowerMap),
    ),
    asText(
      pickField(
        raw,
        [
          "Job_Card_No",
          "jobCard",
          "job_card",
          "jobcard",
          "jobCardNo",
          "job_card_no",
          "mgnregaJobCard",
          "jc",
          "जॉब कार्ड नंबर",
          "जॉब कार्ड",
        ],
        lowerMap,
      ),
    ).toUpperCase(),
    asText(
      pickField(
        raw,
        ["Mobile_No", "mobile", "mobile_no", "mobileNo", "phone", "mob", "मोबाइल"],
        lowerMap,
      ),
    ),
    status,
    asText(
      pickField(
        raw,
        [
          "Rejection_Reason",
          "rejectionReason",
          "rejection_reason",
          "ineligibleReason",
          "अयोग्यता का कारण",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Remarks",
          "remarks",
          "rem",
          "reason",
          "comment",
          "tippani",
          "note",
          "कारण / टिप्पणी",
          "टिप्पणी",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Inspection_Date",
          "verifiedDate",
          "verified_date",
          "inspectionDate",
          "inspection_date",
          "vDate",
          "checkDate",
          "date",
          "जांच तिथि",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(raw, ["Updated_By", "updatedBy", "updated_by", "updBy", "verifiedBy"], lowerMap),
    ),
    asText(
      pickField(
        raw,
        ["Last_Updated", "updatedTime", "updated_time", "lastUpdated", "last_updated", "updTime"],
        lowerMap,
      ),
    ),
    asText(pickField(raw, ["Sahayak_Name", "sahayakName", "sahayak_name"], lowerMap)),
    asText(
      pickField(
        raw,
        [
          "Priority_Order",
          "priorityOrder",
          "priority_order",
          "priority",
          "rank",
          "प्राथमिकता क्रम",
          "प्राथमिकता",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Aadhaar_No", "aadhaarNo", "aadhaar_no", "aadhaar", "aadhar", "uid", "आधार संख्या", "आधार"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Chauhaddi_North", "chauhaddiNorth", "chauhaddi_north", "north", "उत्तर", "उ०"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Chauhaddi_South", "chauhaddiSouth", "chauhaddi_south", "south", "दक्षिण", "द०"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Chauhaddi_East", "chauhaddiEast", "chauhaddi_east", "east", "पूर्व", "पू०"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Chauhaddi_West", "chauhaddiWest", "chauhaddi_west", "west", "पश्चिम", "प०"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Khata_Khesra",
          "khataKhesra",
          "khata_khesra",
          "khata",
          "khesra",
          "खाता खेसरा",
          "खाता/खेसरा",
        ],
        lowerMap,
      ),
    ),
    pickBoolInt(raw, ["Details_Filled", "detailsFilled", "details_filled"], lowerMap),
    asText(pickField(raw, ["Data_Filled_By", "dataFilledBy", "data_filled_by"], lowerMap)),
    asText(pickField(raw, ["Data_Filled_At", "dataFilledAt", "data_filled_at"], lowerMap)),
    pickBoolInt(raw, ["Sanction_Exported", "sanctionExported", "sanction_exported"], lowerMap),
    pickBoolInt(raw, ["Rejection_Exported", "rejectionExported", "rejection_exported"], lowerMap),
    sentToDrdaFlag,
    asText(pickField(raw, ["DRDA_Sent_Date", "drdaSentDate", "drda_sent_date"], lowerMap)),
    asText(pickField(raw, ["DRDA_Sent_By", "drdaSentBy", "drda_sent_by"], lowerMap)),
    holdFlag,
    asText(pickField(raw, ["Hold_Reason", "holdReason", "hold_reason"], lowerMap)),
    asText(pickField(raw, ["Hold_Date", "holdDate", "hold_date"], lowerMap)),
    districtSanctionedFlag,
    asText(
      pickField(
        raw,
        [
          "Eligible_For_Sanction",
          "eligSanctionNote",
          "elig_sanction_note",
          "Eligible for Sanction",
        ],
        lowerMap,
      ),
    ),
    asText(pickField(raw, ["Geo_Tagged", "geoTagged", "geo_tagged", "Geo Tagged"], lowerMap)),
    asText(
      pickField(
        raw,
        [
          "JC_Mapped_Verified",
          "jcMappedVerified",
          "jc_mapped_verified",
          "Job Card No. Mapped & Verified",
          "Job Card No Mapped & Verified",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Aadhaar_Seeding", "aadhaarSeeding", "aadhaar_seeding", "Aadhaar Seeding"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        ["Aadhaar_VBGRAMG", "aadhaarVbgramg", "aadhaar_vbgramg", "Aadhaar Matched With VBGRAMG"],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Aadhaar_Not_Dup1",
          "aadhaarNotDup1",
          "aadhaar_not_dup1",
          "Aadhaar Not Duplicate With PMAYG",
          "Aadhaar Not Duplicate With PMA",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(
        raw,
        [
          "Aadhaar_Not_Dup2",
          "aadhaarNotDup2",
          "aadhaar_not_dup2",
          "Aadhaar Not Duplicate With PMAY",
        ],
        lowerMap,
      ),
    ),
    asText(
      pickField(raw, ["eKYC_Done", "eKycDone", "ekyc_done", "e-KYC Done", "eKYC Done"], lowerMap),
    ),
    asText(
      pickField(raw, ["AI_Validation", "aiValidation", "ai_validation", "AI Validation"], lowerMap),
    ),
    asText(
      pickField(
        raw,
        [
          "Green_Red_Status",
          "greenRedStatus",
          "green_red_status",
          "Current Status (Green/Red)",
          "Current Status",
        ],
        lowerMap,
      ),
    ),
    asInt(pickField(raw, ["Edit_Count", "editCount", "edit_count"], lowerMap)),
    normalizeActivityLog(pickField(raw, ["Activity_Log", "activityLog", "activity_log"], lowerMap)),
    nowIso,
  ];
}

const BULK_CONTAINER_KEYS = ["recordsMap", "beneficiaries", "records", "data", "items"];
const BULK_IGNORED_META_KEYS = new Set([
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

function mapEntriesToList(obj) {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    const existingFbKey = typeof v._fbKey === "string" ? v._fbKey.trim() : "";
    const hasExplicitId = v.id !== undefined && v.id !== null && String(v.id).trim() !== "";
    const fbKey = existingFbKey || (!hasExplicitId && /^\d+$/.test(k) ? "" : k);
    out.push(fbKey ? { ...v, _fbKey: fbKey } : v);
  }
  return out;
}

function extractRawRecordList(node, depth = 0) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) return node;

  for (const key of BULK_CONTAINER_KEYS) {
    const candidate = node[key];
    if (!candidate || typeof candidate !== "object") continue;
    if (Array.isArray(candidate)) return candidate;
    const nested = extractRawRecordList(candidate, depth + 1);
    if (nested && nested.length > 0) return nested;
  }

  // If this looks like a single record wrapper, ignore nested wrapper recursion when objects look like records
  const entries = mapEntriesToList(node);
  const looksLikeBeneficiaryMap = entries.some(
    (item) =>
      item.Registration_ID !== undefined ||
      item.regNo !== undefined ||
      item.reg_no !== undefined ||
      item.Beneficiary_Name !== undefined ||
      item.name !== undefined ||
      item.Panchayat !== undefined ||
      item.panchayat !== undefined,
  );
  if (looksLikeBeneficiaryMap) return entries;

  if (depth < 4) {
    let best = null;
    for (const [k, child] of Object.entries(node)) {
      if (BULK_IGNORED_META_KEYS.has(k) || !child || typeof child !== "object") continue;
      const found = extractRawRecordList(child, depth + 1);
      if (found && (!best || found.length > best.length)) best = found;
    }
    if (best) return best;
  }

  return null;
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

async function lookupExistingRowsForChunk(env, items) {
  const byId = new Map();
  const byReg = new Map();

  const idSet = new Set();
  const regSet = new Set();
  for (const item of items) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const lowerMap = buildLowerFieldMap(item);
    const idVal = asText(pickField(item, ["id"], lowerMap));
    const fbKey = asText(pickField(item, ["_fbKey"], lowerMap));
    const regVal = asText(
      pickField(
        item,
        ["Registration_ID", "regNo", "reg_no", "registrationNo", "registration_no", "bhId"],
        lowerMap,
      ),
    );
    if (idVal) idSet.add(idVal);
    if (fbKey) idSet.add(fbKey);
    if (regVal) regSet.add(regVal.toUpperCase());
  }

  const idList = Array.from(idSet);
  for (let i = 0; i < idList.length; i += D1_BATCH_CHUNK) {
    const sub = idList.slice(i, i + D1_BATCH_CHUNK);
    const placeholders = sub.map(() => "?").join(", ");
    const res = await env.DB.prepare(
      `SELECT id, reg_no, activity_log FROM beneficiaries WHERE id IN (${placeholders}) LIMIT 100`,
    )
      .bind(...sub)
      .all();
    for (const row of res.results || []) {
      byId.set(row.id, row);
      if (row.reg_no) byReg.set(String(row.reg_no).trim().toUpperCase(), row);
    }
  }

  const regList = Array.from(regSet).filter((r) => !byReg.has(r));
  for (let i = 0; i < regList.length; i += D1_BATCH_CHUNK) {
    const sub = regList.slice(i, i + D1_BATCH_CHUNK);
    const placeholders = sub.map(() => "?").join(", ");
    const res = await env.DB.prepare(
      `SELECT id, reg_no, activity_log FROM beneficiaries WHERE UPPER(reg_no) IN (${placeholders}) LIMIT 100`,
    )
      .bind(...sub)
      .all();
    for (const row of res.results || []) {
      byId.set(row.id, row);
      if (row.reg_no) byReg.set(String(row.reg_no).trim().toUpperCase(), row);
    }
  }

  return { byId, byReg };
}

async function handleBulkUpsert(request, env) {
  const parsed = await readJsonBody(request);
  if (parsed.error) return errorResponse(request, env, parsed.error, parsed.status);

  const body = parsed.data;
  const rawList = extractRawRecordList(body);

  if (!rawList) {
    return errorResponse(
      request,
      env,
      "Expected array, { records: [...] }, { beneficiaries: {...} }, or Firebase RTDB export payload",
      400,
    );
  }
  if (rawList.length === 0) {
    return jsonResponse(request, env, { ok: true, upserted: 0, skipped: 0, matched_existing: 0 });
  }

  const mode =
    !Array.isArray(body) && (body?.mode === "replace" || body?.overwrite === true)
      ? "replace"
      : "merge";
  const sql = mode === "replace" ? UPSERT_BENEFICIARY_REPLACE_SQL : UPSERT_BENEFICIARY_MERGE_SQL;
  const nowIso = new Date().toISOString();
  const statements = [];
  let skipped = 0;
  let matchedExisting = 0;

  for (let i = 0; i < rawList.length; i += D1_BATCH_CHUNK) {
    const rawChunk = rawList.slice(i, i + D1_BATCH_CHUNK);
    const { byId, byReg } =
      mode === "merge"
        ? await lookupExistingRowsForChunk(env, rawChunk)
        : { byId: new Map(), byReg: new Map() };

    const chunkStatements = [];
    for (const item of rawChunk) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        skipped++;
        continue;
      }
      const lowerMap = buildLowerFieldMap(item);
      const idVal = asText(pickField(item, ["id"], lowerMap));
      const fbKey = asText(pickField(item, ["_fbKey"], lowerMap));
      const regVal = asText(
        pickField(
          item,
          ["Registration_ID", "regNo", "reg_no", "registrationNo", "registration_no", "bhId"],
          lowerMap,
        ),
      );
      const existing =
        (idVal && byId.get(idVal)) ||
        (fbKey && byId.get(fbKey)) ||
        (regVal && byReg.get(regVal.toUpperCase())) ||
        null;

      if (existing) matchedExisting++;
      const binds = normalizeRecordToBindValues(item, nowIso, existing ? existing.id : "");
      if (!binds) {
        skipped++;
        continue;
      }
      if (existing && mode === "merge") {
        // index 47 is activity_log
        binds[47] = mergeActivityLogJson(existing.activity_log || "[]", binds[47]);
      }
      chunkStatements.push(env.DB.prepare(sql).bind(...binds));
    }

    if (chunkStatements.length > 0) {
      await env.DB.batch(chunkStatements);
      statements.push(...chunkStatements);
    }
  }

  return jsonResponse(request, env, {
    ok: true,
    mode,
    upserted: statements.length,
    skipped,
    matched_existing: matchedExisting,
  });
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

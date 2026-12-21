-- Khizarsarai PMAY-G Awas 2.0 Verification Portal — Cloudflare D1 Schema
-- Database: khizarsarai-pmayg-db
-- Binding:  DB
-- Standards: TEXT PRIMARY KEY (no AUTOINCREMENT), explicit columns, composite indexes for keyset pagination

PRAGMA foreign_keys = ON;

-- 1. Main Beneficiaries Table (mirrors all 47 BeneficiaryRecord fields from Firebase RTDB)
CREATE TABLE IF NOT EXISTS beneficiaries (
  id                  TEXT PRIMARY KEY,
  orig_panchayat      TEXT NOT NULL DEFAULT '',
  reg_no              TEXT NOT NULL DEFAULT '',
  name                TEXT NOT NULL DEFAULT '',
  father              TEXT NOT NULL DEFAULT '',
  panchayat           TEXT NOT NULL DEFAULT '',
  village             TEXT NOT NULL DEFAULT '',
  category            TEXT NOT NULL DEFAULT '',
  job_card            TEXT NOT NULL DEFAULT '',
  mobile              TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'eligible', 'ineligible', 'migrated')),
  rejection_reason    TEXT NOT NULL DEFAULT '',
  remarks             TEXT NOT NULL DEFAULT '',
  verified_date       TEXT NOT NULL DEFAULT '',
  updated_by          TEXT NOT NULL DEFAULT '',
  updated_time        TEXT NOT NULL DEFAULT '',
  sahayak_name        TEXT NOT NULL DEFAULT '',
  priority_order      TEXT NOT NULL DEFAULT '',
  aadhaar_no          TEXT NOT NULL DEFAULT '',
  chauhaddi_north     TEXT NOT NULL DEFAULT '',
  chauhaddi_south     TEXT NOT NULL DEFAULT '',
  chauhaddi_east      TEXT NOT NULL DEFAULT '',
  chauhaddi_west      TEXT NOT NULL DEFAULT '',
  khata_khesra        TEXT NOT NULL DEFAULT '',
  details_filled      INTEGER NOT NULL DEFAULT 0 CHECK (details_filled IN (0, 1)),
  data_filled_by      TEXT NOT NULL DEFAULT '',
  data_filled_at      TEXT NOT NULL DEFAULT '',
  sanction_exported   INTEGER NOT NULL DEFAULT 0 CHECK (sanction_exported IN (0, 1)),
  rejection_exported  INTEGER NOT NULL DEFAULT 0 CHECK (rejection_exported IN (0, 1)),
  sent_to_drda        INTEGER NOT NULL DEFAULT 0 CHECK (sent_to_drda IN (0, 1)),
  drda_sent_date      TEXT NOT NULL DEFAULT '',
  drda_sent_by        TEXT NOT NULL DEFAULT '',
  hold_from_drda      INTEGER NOT NULL DEFAULT 0 CHECK (hold_from_drda IN (0, 1)),
  hold_reason         TEXT NOT NULL DEFAULT '',
  hold_date           TEXT NOT NULL DEFAULT '',
  district_sanctioned INTEGER NOT NULL DEFAULT 0 CHECK (district_sanctioned IN (0, 1)),
  elig_sanction_note  TEXT NOT NULL DEFAULT '',
  geo_tagged          TEXT NOT NULL DEFAULT '',
  jc_mapped_verified  TEXT NOT NULL DEFAULT '',
  aadhaar_seeding     TEXT NOT NULL DEFAULT '',
  aadhaar_vbgramg     TEXT NOT NULL DEFAULT '',
  aadhaar_not_dup1    TEXT NOT NULL DEFAULT '',
  aadhaar_not_dup2    TEXT NOT NULL DEFAULT '',
  ekyc_done           TEXT NOT NULL DEFAULT '',
  ai_validation       TEXT NOT NULL DEFAULT '',
  green_red_status    TEXT NOT NULL DEFAULT '',
  edit_count          INTEGER NOT NULL DEFAULT 0,
  activity_log        TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(activity_log)),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Fast filtering & keyset pagination indexes
CREATE INDEX IF NOT EXISTS idx_beneficiaries_panchayat
  ON beneficiaries (panchayat);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_status
  ON beneficiaries (status);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_panchayat_status
  ON beneficiaries (panchayat, status);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_panchayat_id
  ON beneficiaries (panchayat, id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_reg_no
  ON beneficiaries (reg_no);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_job_card
  ON beneficiaries (job_card);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_workflow_flags
  ON beneficiaries (district_sanctioned, sent_to_drda, hold_from_drda);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_updated_id
  ON beneficiaries (updated_at DESC, id DESC);

-- 2. Portal Metadata Table (sahayaks, PINs, signatures, toggles, masterPanchayats, prefixes)
CREATE TABLE IF NOT EXISTS portal_meta (
  key         TEXT PRIMARY KEY,
  value_json  TEXT NOT NULL CHECK (json_valid(value_json)),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 3. Job Card Directory Table (for VB-G RAM G dropdown autocomplete)
CREATE TABLE IF NOT EXISTS jc_directory (
  job_card    TEXT PRIMARY KEY,
  name        TEXT NOT NULL DEFAULT '',
  father      TEXT NOT NULL DEFAULT '',
  panchayat   TEXT NOT NULL DEFAULT '',
  village     TEXT NOT NULL DEFAULT '',
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_jc_directory_panchayat
  ON jc_directory (panchayat);

-- 4. Shared Mobile Batches Table (10-digit mobile number filtered links)
CREATE TABLE IF NOT EXISTS shared_batches (
  mobile      TEXT PRIMARY KEY,
  label       TEXT NOT NULL DEFAULT '',
  ids_json    TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(ids_json)),
  updated_at  INTEGER NOT NULL DEFAULT 0,
  updated_by  TEXT NOT NULL DEFAULT ''
);

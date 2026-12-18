export type VerificationStatus = "pending" | "eligible" | "ineligible" | "migrated";

export type MainTab =
  | "dashboard"
  | "pending"
  | "verified"
  | "noKhata"
  | "hold"
  | "drda"
  | "sanctioned";

export type VerifiedSubfilter =
  | "all"
  | "eligible"
  | "today_eligible"
  | "ineligible"
  | "today_ineligible"
  | "migrated";

export type NoKhataSubfilter = "all" | "eligible" | "hold_drda" | "sanctioned_no_khata";

export type AuthTab = "sahayak" | "master" | "public";

export type AuthRole = "sahayak" | "master" | "public" | "shared_mobile";

export interface ActivityLogEntry {
  by: string;
  at: string;
  action: string;
}

export interface BeneficiaryRecord {
  _fbKey: string;
  _origPanchayat: string;
  id: string;
  regNo: string;
  name: string;
  father: string;
  panchayat: string;
  village: string;
  category: string;
  jobCard: string;
  mobile: string;
  status: VerificationStatus;
  rejectionReason: string;
  remarks: string;
  verifiedDate: string;
  updatedBy: string;
  updatedTime: string;
  sahayakName: string;
  priorityOrder: string;
  aadhaarNo: string;
  chauhaddiNorth: string;
  chauhaddiSouth: string;
  chauhaddiEast: string;
  chauhaddiWest: string;
  khataKhesra: string;
  detailsFilled?: boolean;
  dataFilledBy?: string;
  dataFilledAt?: string;
  sanctionExported: boolean;
  rejectionExported: boolean;
  sentToDrda: boolean;
  drdaSentDate: string;
  drdaSentBy: string;
  holdFromDrda: boolean;
  holdReason: string;
  holdDate: string;
  districtSanctioned: boolean;
  eligSanctionNote: string;
  geoTagged: string;
  jcMappedVerified: string;
  aadhaarSeeding: string;
  aadhaarVbgramg: string;
  aadhaarNotDup1: string;
  aadhaarNotDup2: string;
  eKycDone: string;
  aiValidation: string;
  greenRedStatus: string;
  editCount: number;
  activityLog?: ActivityLogEntry[];
}

export interface SahayakConfig {
  id: string;
  name: string;
  pin: string;
  panchayats: string[];
  signature: string;
  enableSignature: boolean;
}

export interface PanchayatInfo {
  code: string;
  hi: string;
  jcCode: string;
  url: string;
}

export interface JobCardDirectoryEntry {
  jobCard: string;
  name: string;
  father: string;
  panchayat: string;
  village: string;
}

export interface SharedBatch {
  mobile: string;
  label?: string;
  ids: string[];
  updatedAt?: number;
  updatedBy?: string;
}

export interface AuthSession {
  role: AuthRole;
  isSuper?: boolean;
  sahayakId?: string;
  sahayakName?: string;
  mobile?: string;
  label?: string;
  allowedIds?: string[];
}

export interface PortalFilters {
  sahayak: string;
  panchayat: string;
  village: string;
  category: string;
  jobCard: string;
  search: string;
}

export interface PortalPages {
  pending: number;
  verified: number;
  noKhata: number;
  hold: number;
  drda: number;
  sanctioned: number;
  jctable: number;
}

export interface DuplicateRemovalItem {
  record: BeneficiaryRecord;
  reason: string;
  mergedInto?: BeneficiaryRecord;
}

export interface DuplicateAnalysis {
  keepList: BeneficiaryRecord[];
  removeList: DuplicateRemovalItem[];
}

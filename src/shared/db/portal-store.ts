import { batch, createMemo, createSignal } from "solid-js";
import { createStore, unwrap, type SetStoreFunction } from "solid-js/store";
import {
  AUTH_SESSION_KEY,
  CACHE_SCHEMA_VERSION,
  DEFAULT_MASTER_PIN,
  DEFAULT_PANCHAYATS,
  DEFAULT_PUBLIC_PIN,
  DEFAULT_SAHAYAKS,
  DEFAULT_SAHAYAK_PIN,
  DEFAULT_SUPER_MASTER_PIN,
  DEFAULT_VILLAGE_JC_PREFIXES,
  STORAGE_KEY,
  SUMMARY_CACHE_KEY,
  analyzeDuplicates,
  appendRecordActivity,
  cleanRemarksText,
  computeFilterFacetsAndFiltered,
  computeSinglePassPortalMetrics,
  createPanchayatResolver,
  get8PointIssuesForRecord,
  getActorName,
  getLoggedInSahayak,
  getPanchayatVbgramgUrl,
  getScopeRecords,
  hasActualJobCard,
  hasKhataKhesraValue,
  isMasterUser,
  isReadOnlyUser,
  isSuperMasterUser,
  learnVillageJobCardPrefixesFromRecords,
  normVillageKey,
  normalizeRecord,
  nowTimeFormatted,
  setActiveUndoHandler,
  showToast,
  todayFormatted,
  validateJobCardCode,
  type AuthSession,
  type AuthTab,
  type BeneficiaryRecord,
  type FilterFacetsResult,
  type JobCardDirectoryEntry,
  type MainTab,
  type NoKhataSubfilter,
  type PanchayatInfo,
  type PortalFilters,
  type PortalPages,
  type SahayakConfig,
  type SharedBatch,
  type SinglePassPortalMetrics,
  type VerificationStatus,
  type VerifiedSubfilter,
} from "@shared/lib";
import {
  API_BASE_URL,
  API_CONFIG_STORAGE_KEY,
  PORTAL_ROOT,
  bulkDeleteBeneficiariesFromApi,
  bulkUpsertBeneficiariesToApi,
  bulkUpsertJcDirectoryToApi,
  deleteBeneficiaryFromApi,
  fetchAllBeneficiariesFromApi,
  fetchJcDirectoryFromApi,
  fetchMetaFromApi,
  fetchSharedBatchesFromApi,
  normalizeApiBaseUrl,
  patchBeneficiaryInApi,
  patchMetaInApi,
  putSharedBatchToApi,
  resolveDefaultApiBaseUrl,
  sanitizeRecordId,
  type BulkUpsertMode,
  type BulkUpsertResponse,
} from "./api-client";

export interface SanctionModalState {
  open: boolean;
  recId: string;
  markEligible: boolean;
  draftRemarks: string;
}

export interface SyncOverlayState {
  open: boolean;
  title: string;
  sub: string;
  percent: number;
}

interface PortalState {
  masterPin: string;
  superMasterPin: string;
  publicPin: string;
  showSahayakActionTabs: boolean;
  sahayaks: SahayakConfig[];
  supervisorName: string;
  supervisorSignature: string;
  bdoSignature: string;
  ddcSignature: string;
  enableSupervisorSignature: boolean;
  enableBdoSignature: boolean;
  enableDdcSignature: boolean;
  enableSahayakSignature: boolean;
  enableDigitalSignatures: boolean;
  enableRemandReason: boolean;
  masterPanchayats: PanchayatInfo[];
  villageJobCardPrefixes: Record<string, string>;
  learnedVillagePrefixes: Record<string, string>;
  jcDirectory: JobCardDirectoryEntry[];
  records: BeneficiaryRecord[];
  sharedBatches: Record<string, SharedBatch>;

  selectedSanctionIds: string[];
  selectedRejectionIds: string[];
  selectedSanctionedIds: string[];
  selectedShareIds: string[];
  editingTableRows: string[];

  auth: AuthSession | null;
  authTab: AuthTab;
  activeTab: MainTab;
  verifiedSubfilter: VerifiedSubfilter;
  noKhataSubfilter: NoKhataSubfilter;
  filters: PortalFilters;
  pages: PortalPages;

  setupModalOpen: boolean;
  firebaseModalOpen: boolean;
  dedupeModalOpen: boolean;
  shareMobileModalOpen: boolean;
  sanctionModal: SanctionModalState;
  syncOverlay: SyncOverlayState;
}

function createInitialState(): PortalState {
  return {
    masterPin: DEFAULT_MASTER_PIN,
    superMasterPin: DEFAULT_SUPER_MASTER_PIN,
    publicPin: DEFAULT_PUBLIC_PIN,
    showSahayakActionTabs: false,
    sahayaks: DEFAULT_SAHAYAKS.map((s) => ({ ...s, panchayats: [...s.panchayats] })),
    supervisorName: "पंकज कुमार",
    supervisorSignature: "",
    bdoSignature: "",
    ddcSignature: "",
    enableSupervisorSignature: true,
    enableBdoSignature: true,
    enableDdcSignature: true,
    enableSahayakSignature: true,
    enableDigitalSignatures: true,
    enableRemandReason: true,
    masterPanchayats: DEFAULT_PANCHAYATS.map((p) => ({ ...p })),
    villageJobCardPrefixes: { ...DEFAULT_VILLAGE_JC_PREFIXES },
    learnedVillagePrefixes: {},
    jcDirectory: [],
    records: [],
    sharedBatches: {},

    selectedSanctionIds: [],
    selectedRejectionIds: [],
    selectedSanctionedIds: [],
    selectedShareIds: [],
    editingTableRows: [],

    auth: null,
    authTab: "sahayak",
    activeTab: "dashboard",
    verifiedSubfilter: "all",
    noKhataSubfilter: "all",
    filters: {
      sahayak: "ALL",
      panchayat: "ALL",
      village: "ALL",
      category: "ALL",
      jobCard: "ALL",
      search: "",
    },
    pages: {
      pending: 1,
      verified: 1,
      noKhata: 1,
      hold: 1,
      drda: 1,
      sanctioned: 1,
      jctable: 1,
    },

    setupModalOpen: false,
    firebaseModalOpen: false,
    dedupeModalOpen: false,
    shareMobileModalOpen: false,
    sanctionModal: { open: false, recId: "", markEligible: false, draftRemarks: "" },
    syncOverlay: { open: false, title: "", sub: "", percent: 0 },
  };
}

const [recordsSignal, setRecordsSignal] = createSignal<BeneficiaryRecord[]>([], { equals: false });
const [jcDirectorySignal, setJcDirectorySignal] = createSignal<JobCardDirectoryEntry[]>([], {
  equals: false,
});
const [rawPortalState, rawSetPortalState] = createStore<PortalState>(createInitialState());

export const portalState: PortalState = new Proxy(rawPortalState, {
  get(target, prop, receiver) {
    if (prop === "records") return recordsSignal();
    if (prop === "jcDirectory") return jcDirectorySignal();
    return Reflect.get(target, prop, receiver);
  },
});

export const setPortalState = ((...args: unknown[]) => {
  if (args[0] === "records") {
    if (args.length === 2) {
      const val = args[1];
      setRecordsSignal((prev) =>
        typeof val === "function"
          ? (val as (p: BeneficiaryRecord[]) => BeneficiaryRecord[])(prev)
          : (val as BeneficiaryRecord[]),
      );
      return;
    }
    if (args.length === 3) {
      const selector = args[1];
      const updater = args[2];
      setRecordsSignal((prev) => {
        if (typeof selector === "number") {
          const next = prev.slice();
          const cur = next[selector];
          next[selector] =
            typeof updater === "function"
              ? (updater as (r: BeneficiaryRecord) => BeneficiaryRecord)(cur)
              : (updater as BeneficiaryRecord);
          return next;
        }
        if (typeof selector === "function") {
          const pred = selector as (r: BeneficiaryRecord, i: number) => boolean;
          let changed = false;
          const next = prev.map((r, i) => {
            if (!pred(r, i)) return r;
            changed = true;
            return typeof updater === "function"
              ? (updater as (r: BeneficiaryRecord) => BeneficiaryRecord)(r)
              : (updater as BeneficiaryRecord);
          });
          return changed ? next : prev;
        }
        return prev;
      });
      return;
    }
  }
  if (args[0] === "jcDirectory" && args.length === 2) {
    const val = args[1];
    setJcDirectorySignal((prev) =>
      typeof val === "function"
        ? (val as (p: JobCardDirectoryEntry[]) => JobCardDirectoryEntry[])(prev)
        : (val as JobCardDirectoryEntry[]),
    );
    return;
  }
  return (rawSetPortalState as (...a: unknown[]) => unknown)(...args);
}) as SetStoreFunction<PortalState>;

export interface WarmSummaryCache {
  version: number;
  dbKey: string;
  scopeKey: string;
  recordsNode: "recordsMap" | "records";
  remoteRecordCount: number;
  totalRecords: number;
  updatedAt: number;
  kpi: SinglePassPortalMetrics["kpi"];
  tabCounts: SinglePassPortalMetrics["tabCounts"];
  newExportCounts: SinglePassPortalMetrics["newExportCounts"];
  panchayatRows: SinglePassPortalMetrics["panchayatRows"];
  facets: {
    panchayats: FilterFacetsResult["panchayats"];
    villages: FilterFacetsResult["villages"];
    categories: FilterFacetsResult["categories"];
    jcStats: FilterFacetsResult["jcStats"];
  };
}

export const [fbConnected, setFbConnected] = createSignal(false);
export const [fbStatusText, setFbStatusText] = createSignal("कनेक्ट हो रहा है...");
export const [fbRecordsLoading, setFbRecordsLoading] = createSignal(false);
export const [fbRecordsNode, setFbRecordsNode] = createSignal<"recordsMap" | "records">(
  "recordsMap",
);
export const [fbRemoteRecordCount, setFbRemoteRecordCount] = createSignal(0);
export const [fbDatabaseUrl, setFbDatabaseUrl] = createSignal(resolveDefaultApiBaseUrl());
export const [prefillShareMobile, setPrefillShareMobile] = createSignal("");
export const [printHtml, setPrintHtml] = createSignal("");
export const [warmSummaryCache, setWarmSummaryCache] = createSignal<WarmSummaryCache | null>(null);
export const [idbHydrating, setIdbHydrating] = createSignal(false);

let activeApiBaseUrl: string = resolveDefaultApiBaseUrl();
let fbMetaIsStringPanchayats = false;
let fbMetaTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;
let bootStartMs = 0;
let syncInFlight = false;
let lastSyncMs = 0;
let lifecycleListenersAttached = false;
const MIN_RESYNC_COOLDOWN_MS = 15000;

export const scopeRecords = createMemo(() =>
  getScopeRecords(
    portalState.records,
    portalState.auth,
    portalState.sahayaks,
    portalState.masterPanchayats,
  ),
);

export const filterFacets = createMemo(() =>
  computeFilterFacetsAndFiltered(
    scopeRecords(),
    portalState.sahayaks,
    portalState.filters,
    portalState.villageJobCardPrefixes,
    portalState.learnedVillagePrefixes,
    validateJobCardCode,
    portalState.masterPanchayats,
  ),
);

export const filteredRecords = createMemo(() => filterFacets().filtered);

export const portalMetrics = createMemo(() =>
  computeSinglePassPortalMetrics(
    filteredRecords(),
    portalState.sahayaks,
    portalState.masterPanchayats,
    getVbgramgUrlForRecord,
  ),
);

export function getFirebaseKeyForRecord(record: BeneficiaryRecord): string {
  return sanitizeRecordId(record._fbKey || record.id || record.regNo);
}

const IDB_NAME = "khizarsarai_pmayg_idb";
const IDB_STORE = "snapshot";
const IDB_KEY = "records_cache_v2";
const LEGACY_IDB_KEY = "records_cache_v1";

function getDbCacheKey(apiUrl = fbDatabaseUrl()): string {
  return `${normalizeApiBaseUrl(apiUrl) || API_BASE_URL}|${PORTAL_ROOT}`;
}

function getAuthScopeKey(authObj: AuthSession | null): string {
  if (!authObj) return "anon";
  if (authObj.role === "sahayak") return `sahayak:${authObj.sahayakId || ""}`;
  if (authObj.role === "shared_mobile") return `shared:${authObj.mobile || ""}`;
  return authObj.role;
}

function toPlainRecord(r: BeneficiaryRecord): BeneficiaryRecord {
  const raw = unwrap(r);
  if (!raw.activityLog) return { ...raw };
  const rawLogs = unwrap(raw.activityLog);
  return {
    ...raw,
    activityLog: Array.isArray(rawLogs) ? rawLogs.map((a) => ({ ...unwrap(a) })) : undefined,
  };
}

function toPlainSharedBatches(batches: Record<string, SharedBatch>): Record<string, SharedBatch> {
  const raw = unwrap(batches);
  const out: Record<string, SharedBatch> = {};
  for (const key of Object.keys(raw)) {
    const b = unwrap(raw[key]);
    if (b && typeof b === "object") {
      out[key] = { ...b, ids: Array.isArray(b.ids) ? [...unwrap(b.ids)] : [] };
    }
  }
  return out;
}

function openRecordsIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

let idbSaveTimer: ReturnType<typeof setTimeout> | null = null;
let summarySaveTimer: ReturnType<typeof setTimeout> | null = null;

function persistWarmSummaryCacheNow(): void {
  if (!portalState.auth || portalState.records.length === 0) return;
  try {
    const scoped = getScopeRecords(
      unwrap(portalState.records),
      portalState.auth,
      unwrap(portalState.sahayaks),
      unwrap(portalState.masterPanchayats),
    );
    const defaultFilters: PortalFilters = {
      sahayak:
        portalState.auth.role === "sahayak" && portalState.auth.sahayakId
          ? portalState.auth.sahayakId
          : "ALL",
      panchayat: "ALL",
      village: "ALL",
      category: "ALL",
      jobCard: "ALL",
      search: "",
    };
    const masterGps = unwrap(portalState.masterPanchayats);
    const sahs = unwrap(portalState.sahayaks);
    const facets = computeFilterFacetsAndFiltered(
      scoped,
      sahs,
      defaultFilters,
      unwrap(portalState.villageJobCardPrefixes),
      unwrap(portalState.learnedVillagePrefixes),
      validateJobCardCode,
      masterGps,
    );
    const metrics = computeSinglePassPortalMetrics(
      facets.filtered,
      sahs,
      masterGps,
      getVbgramgUrlForRecord,
    );
    const summaryPayload: WarmSummaryCache = {
      version: CACHE_SCHEMA_VERSION,
      dbKey: getDbCacheKey(),
      scopeKey: getAuthScopeKey(portalState.auth),
      recordsNode: fbRecordsNode(),
      remoteRecordCount: fbRemoteRecordCount() || portalState.records.length,
      totalRecords: portalState.records.length,
      updatedAt: Date.now(),
      kpi: metrics.kpi,
      tabCounts: metrics.tabCounts,
      newExportCounts: metrics.newExportCounts,
      panchayatRows: metrics.panchayatRows,
      facets: {
        panchayats: facets.panchayats,
        villages: facets.villages,
        categories: facets.categories,
        jcStats: facets.jcStats,
      },
    };
    setWarmSummaryCache(summaryPayload);
    localStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(summaryPayload));
  } catch {
    // ignore localStorage quota errors cleanly
  }
}

function scheduleWarmSummaryCache(): void {
  if (summarySaveTimer) clearTimeout(summarySaveTimer);
  summarySaveTimer = setTimeout(() => {
    summarySaveTimer = null;
    persistWarmSummaryCacheNow();
  }, 60);
}

function clearIdbCacheSafely(): void {
  if (idbSaveTimer) {
    clearTimeout(idbSaveTimer);
    idbSaveTimer = null;
  }
  void (async () => {
    try {
      const db = await openRecordsIdb();
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_KEY);
      store.delete(LEGACY_IDB_KEY);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      // ignore in restricted contexts
    }
  })();
}

export function clearAllDataCachesSafely(): void {
  if (summarySaveTimer) {
    clearTimeout(summarySaveTimer);
    summarySaveTimer = null;
  }
  try {
    localStorage.removeItem(SUMMARY_CACHE_KEY);
  } catch {
    // ignore
  }
  setWarmSummaryCache(null);
  clearIdbCacheSafely();
}

function scheduleSaveRecordsToIdb(): void {
  scheduleWarmSummaryCache();
  if (idbSaveTimer) clearTimeout(idbSaveTimer);
  idbSaveTimer = setTimeout(() => {
    idbSaveTimer = null;
    void (async () => {
      try {
        const db = await openRecordsIdb();
        const plainRecords = unwrap(portalState.records).map(toPlainRecord);
        const plainJc = unwrap(portalState.jcDirectory).map((d) => ({ ...unwrap(d) }));
        const plainBatches = toPlainSharedBatches(portalState.sharedBatches);
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(
          {
            version: CACHE_SCHEMA_VERSION,
            dbKey: getDbCacheKey(),
            recordsNode: fbRecordsNode(),
            remoteRecordCount: fbRemoteRecordCount(),
            updatedAt: Date.now(),
            records: plainRecords,
            jcDirectory: plainJc,
            sharedBatches: plainBatches,
          },
          IDB_KEY,
        );
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      } catch {
        // IndexedDB optional cache; ignore in restricted contexts
      }
    })();
  }, 220);
}

interface IdbSnapshotPayload {
  version?: number;
  dbKey?: string;
  recordsNode?: "recordsMap" | "records";
  remoteRecordCount?: number;
  records?: BeneficiaryRecord[];
  jcDirectory?: JobCardDirectoryEntry[];
  sharedBatches?: Record<string, SharedBatch>;
}

async function loadRecordsCacheFromIdb(expectedDbUrl: string): Promise<void> {
  const idbT0 = typeof performance !== "undefined" ? performance.now() : 0;
  setIdbHydrating(true);
  try {
    const db = await openRecordsIdb();
    const cached = await new Promise<IdbSnapshotPayload | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as IdbSnapshotPayload) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });

    if (!cached) {
      // Check if legacy v1 cache exists and purge on version mismatch
      const hasLegacy = await new Promise<boolean>((resolve) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).getKey(LEGACY_IDB_KEY);
        req.onsuccess = () => resolve(Boolean(req.result));
        req.onerror = () => resolve(false);
        tx.oncomplete = () => db.close();
      }).catch(() => false);
      if (hasLegacy) {
        clearAllDataCachesSafely();
      }
      return;
    }

    const expectedDbKey = getDbCacheKey(expectedDbUrl);
    if (cached.version !== CACHE_SCHEMA_VERSION || cached.dbKey !== expectedDbKey) {
      console.info("[PMAYG Perf] Cache schema/version mismatch — clearing stale cache safely.");
      clearAllDataCachesSafely();
      return;
    }

    const idbReadEnd = typeof performance !== "undefined" ? performance.now() : 0;
    batch(() => {
      if (cached.recordsNode === "recordsMap" || cached.recordsNode === "records") {
        setFbRecordsNode(cached.recordsNode);
      }
      if (
        typeof cached.remoteRecordCount === "number" &&
        cached.remoteRecordCount > 0 &&
        fbRemoteRecordCount() === 0
      ) {
        setFbRemoteRecordCount(cached.remoteRecordCount);
      }
      if (
        cached.sharedBatches &&
        typeof cached.sharedBatches === "object" &&
        Object.keys(portalState.sharedBatches).length === 0
      ) {
        setPortalState("sharedBatches", cached.sharedBatches);
      }
      if (portalState.jcDirectory.length === 0 && Array.isArray(cached.jcDirectory)) {
        setPortalState("jcDirectory", cached.jcDirectory);
      }
      if (
        portalState.records.length === 0 &&
        Array.isArray(cached.records) &&
        cached.records.length > 0
      ) {
        setPortalState("records", cached.records);
        refreshLearnedVillagePrefixes();
      }
    });

    if (portalState.records.length > 0 && portalState.auth && !warmSummaryCache()) {
      persistWarmSummaryCacheNow();
    }

    if (typeof performance !== "undefined") {
      const readMs = (idbReadEnd - idbT0).toFixed(1);
      const applyMs = (performance.now() - idbReadEnd).toFixed(1);
      const totalMs = (performance.now() - idbT0).toFixed(1);
      console.info(
        `[PMAYG Perf] IDB hydrated ${portalState.records.length} records in ${totalMs}ms (read ${readMs}ms + apply ${applyMs}ms)`,
      );
    }
  } catch {
    // ignore IndexedDB cache miss
  } finally {
    setIdbHydrating(false);
  }
}

export function saveConfigToLocal(): void {
  try {
    const payload = {
      masterPin: portalState.masterPin || DEFAULT_MASTER_PIN,
      superMasterPin: portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN,
      publicPin: portalState.publicPin || DEFAULT_PUBLIC_PIN,
      showSahayakActionTabs: Boolean(portalState.showSahayakActionTabs),
      sahayaks: unwrap(portalState.sahayaks),
      supervisorName: portalState.supervisorName || "पंकज कुमार",
      supervisorSignature: portalState.supervisorSignature || "",
      bdoSignature: portalState.bdoSignature || "",
      ddcSignature: portalState.ddcSignature || "",
      enableSupervisorSignature: portalState.enableSupervisorSignature !== false,
      enableBdoSignature: portalState.enableBdoSignature !== false,
      enableDdcSignature: portalState.enableDdcSignature !== false,
      enableSahayakSignature: portalState.enableSahayakSignature !== false,
      enableDigitalSignatures: Boolean(portalState.enableDigitalSignatures),
      enableRemandReason: portalState.enableRemandReason !== false,
      masterPanchayats: unwrap(portalState.masterPanchayats),
      villageJobCardPrefixes: unwrap(portalState.villageJobCardPrefixes),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function saveStateToLocal(): void {
  saveConfigToLocal();
  scheduleSaveRecordsToIdb();
}

function loadWarmSummarySync(expectedDbUrl: string, session: AuthSession | null): void {
  try {
    const raw = localStorage.getItem(SUMMARY_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as WarmSummaryCache | null;
    if (!parsed || typeof parsed !== "object") return;
    const expectedDbKey = getDbCacheKey(expectedDbUrl);
    if (parsed.version !== CACHE_SCHEMA_VERSION || parsed.dbKey !== expectedDbKey) {
      clearAllDataCachesSafely();
      return;
    }
    if (parsed.scopeKey === getAuthScopeKey(session)) {
      setWarmSummaryCache(parsed);
      if (parsed.recordsNode === "recordsMap" || parsed.recordsNode === "records") {
        setFbRecordsNode(parsed.recordsNode);
      }
      if (parsed.remoteRecordCount > 0) {
        setFbRemoteRecordCount(parsed.remoteRecordCount);
      }
      if (parsed.totalRecords > 0) {
        setFbStatusText(`D1 Sync (${parsed.totalRecords})...`);
      }
    }
  } catch {
    try {
      localStorage.removeItem(SUMMARY_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function loadStateFromLocal(
  expectedDbUrl = getSavedFirebaseDatabaseUrl(),
  session: AuthSession | null = loadAuthSession(),
): void {
  loadWarmSummarySync(expectedDbUrl, session);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return;

    batch(() => {
      if (parsed.masterPin) setPortalState("masterPin", String(parsed.masterPin));
      if (parsed.superMasterPin) setPortalState("superMasterPin", String(parsed.superMasterPin));
      if (parsed.publicPin) setPortalState("publicPin", String(parsed.publicPin));
      if (typeof parsed.showSahayakActionTabs === "boolean") {
        setPortalState("showSahayakActionTabs", parsed.showSahayakActionTabs);
      }
      if (typeof parsed.supervisorName === "string" && parsed.supervisorName.trim()) {
        setPortalState("supervisorName", parsed.supervisorName.trim());
      }
      if (typeof parsed.supervisorSignature === "string") {
        setPortalState("supervisorSignature", parsed.supervisorSignature);
      }
      if (typeof parsed.bdoSignature === "string") {
        setPortalState("bdoSignature", parsed.bdoSignature);
      }
      if (typeof parsed.ddcSignature === "string") {
        setPortalState("ddcSignature", parsed.ddcSignature);
      }
      if (typeof parsed.enableSupervisorSignature === "boolean") {
        setPortalState("enableSupervisorSignature", parsed.enableSupervisorSignature);
      }
      if (typeof parsed.enableBdoSignature === "boolean") {
        setPortalState("enableBdoSignature", parsed.enableBdoSignature);
      }
      if (typeof parsed.enableDdcSignature === "boolean") {
        setPortalState("enableDdcSignature", parsed.enableDdcSignature);
      }
      if (typeof parsed.enableSahayakSignature === "boolean") {
        setPortalState("enableSahayakSignature", parsed.enableSahayakSignature);
      }
      if (typeof parsed.enableDigitalSignatures === "boolean") {
        setPortalState("enableDigitalSignatures", parsed.enableDigitalSignatures);
      }
      if (typeof parsed.enableRemandReason === "boolean") {
        setPortalState("enableRemandReason", parsed.enableRemandReason);
      }
      if (Array.isArray(parsed.sahayaks) && parsed.sahayaks.length > 0) {
        setPortalState(
          "sahayaks",
          (parsed.sahayaks as SahayakConfig[]).map((s) => ({
            ...s,
            signature: s.signature ?? "",
            enableSignature: s.enableSignature !== false,
            panchayats: Array.isArray(s.panchayats) ? s.panchayats : [],
          })),
        );
      }
      if (Array.isArray(parsed.masterPanchayats) && parsed.masterPanchayats.length > 0) {
        setPortalState("masterPanchayats", parsed.masterPanchayats as PanchayatInfo[]);
      }
      if (parsed.villageJobCardPrefixes && typeof parsed.villageJobCardPrefixes === "object") {
        setPortalState("villageJobCardPrefixes", {
          ...DEFAULT_VILLAGE_JC_PREFIXES,
          ...(parsed.villageJobCardPrefixes as Record<string, string>),
        });
      }
      if (Array.isArray(parsed.jcDirectory)) {
        setPortalState("jcDirectory", parsed.jcDirectory as JobCardDirectoryEntry[]);
      }
      if (Array.isArray(parsed.records) && parsed.records.length > 0) {
        const resolveGp = createPanchayatResolver(portalState.masterPanchayats);
        const normalized = parsed.records
          .map((r, i) => normalizeRecord(r, i, portalState.masterPanchayats, resolveGp))
          .filter((r): r is BeneficiaryRecord => r !== null);
        setPortalState("records", normalized);
      }
    });
  } catch (err) {
    console.warn("LocalStorage load failed:", err);
  }
}

export function refreshLearnedVillagePrefixes(): void {
  setPortalState(
    "learnedVillagePrefixes",
    learnVillageJobCardPrefixesFromRecords(unwrap(portalState.records)),
  );
}

export function saveAuthSession(authObj: AuthSession | null): void {
  setPortalState("auth", authObj);
  try {
    if (authObj) {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(authObj));
    } else {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // ignore sessionStorage restrictions
  }
  const sah = getLoggedInSahayak(authObj, portalState.sahayaks);
  if (authObj?.role === "sahayak" && sah) {
    setPortalState("filters", "sahayak", sah.id);
  }
  if (authObj) {
    if (portalState.records.length > 0) {
      scheduleSaveRecordsToIdb();
    }
    void syncFromD1Api(activeApiBaseUrl, { showToastOnError: false });
  }
}

function loadAuthSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (
      parsed &&
      (parsed.role === "master" ||
        parsed.role === "public" ||
        parsed.role === "sahayak" ||
        parsed.role === "shared_mobile")
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function logoutPortal(): void {
  clearAllDataCachesSafely();
  setActiveUndoHandler(null);
  saveAuthSession(null);
  batch(() => {
    setPortalState("records", []);
    setPortalState("jcDirectory", []);
    setPortalState("learnedVillagePrefixes", {});
    setPortalState("selectedSanctionIds", []);
    setPortalState("selectedRejectionIds", []);
    setPortalState("selectedSanctionedIds", []);
    setPortalState("selectedShareIds", []);
    setPortalState("editingTableRows", []);
    setPortalState("activeTab", "dashboard");
    setPortalState("verifiedSubfilter", "all");
    setPortalState("noKhataSubfilter", "all");
    setPortalState("setupModalOpen", false);
    setPortalState("firebaseModalOpen", false);
    setPortalState("dedupeModalOpen", false);
    setPortalState("shareMobileModalOpen", false);
    setPortalState("sanctionModal", {
      open: false,
      recId: "",
      markEligible: false,
      draftRemarks: "",
    });
    setPortalState("filters", {
      sahayak: "ALL",
      panchayat: "ALL",
      village: "ALL",
      category: "ALL",
      jobCard: "ALL",
      search: "",
    });
    setPortalState("pages", {
      pending: 1,
      verified: 1,
      noKhata: 1,
      hold: 1,
      drda: 1,
      sanctioned: 1,
      jctable: 1,
    });
    setFbRemoteRecordCount(0);
    setFbRecordsLoading(false);
  });
}

export function getSavedFirebaseDatabaseUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const apiParam = params.get("api") || params.get("fb");
    if (apiParam) {
      const decoded = normalizeApiBaseUrl(decodeURIComponent(apiParam));
      if (decoded && !decoded.includes("firebaseio.com")) {
        localStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify({ apiBaseUrl: decoded }));
        return decoded;
      }
    }
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(API_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { apiBaseUrl?: string };
      if (parsed?.apiBaseUrl) {
        return normalizeApiBaseUrl(parsed.apiBaseUrl) || resolveDefaultApiBaseUrl();
      }
    }
  } catch {
    // ignore
  }
  return resolveDefaultApiBaseUrl();
}

function ensurePreconnect(rawUrl: string): void {
  if (typeof document === "undefined") return;
  try {
    const origin = new URL(rawUrl).origin;
    if (!document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = origin;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    }
  } catch {
    // ignore invalid URL
  }
}

function applyMetaFromServer(meta: Record<string, unknown> | null): void {
  if (!meta || typeof meta !== "object") return;
  batch(() => {
    if (meta.masterPin) setPortalState("masterPin", String(meta.masterPin));
    if (meta.superMasterPin) setPortalState("superMasterPin", String(meta.superMasterPin));
    if (meta.publicPin) setPortalState("publicPin", String(meta.publicPin));
    if (typeof meta.showSahayakActionTabs === "boolean") {
      setPortalState("showSahayakActionTabs", meta.showSahayakActionTabs);
    }
    if (typeof meta.supervisorName === "string" && meta.supervisorName.trim()) {
      setPortalState("supervisorName", meta.supervisorName.trim());
    }
    if (typeof meta.supervisorSignature === "string") {
      setPortalState("supervisorSignature", meta.supervisorSignature);
    }
    if (typeof meta.bdoSignature === "string") {
      setPortalState("bdoSignature", meta.bdoSignature);
    }
    if (typeof meta.ddcSignature === "string") {
      setPortalState("ddcSignature", meta.ddcSignature);
    }
    if (typeof meta.enableSupervisorSignature === "boolean") {
      setPortalState("enableSupervisorSignature", meta.enableSupervisorSignature);
    }
    if (typeof meta.enableBdoSignature === "boolean") {
      setPortalState("enableBdoSignature", meta.enableBdoSignature);
    }
    if (typeof meta.enableDdcSignature === "boolean") {
      setPortalState("enableDdcSignature", meta.enableDdcSignature);
    }
    if (typeof meta.enableSahayakSignature === "boolean") {
      setPortalState("enableSahayakSignature", meta.enableSahayakSignature);
    }
    if (typeof meta.enableDigitalSignatures === "boolean") {
      setPortalState("enableDigitalSignatures", meta.enableDigitalSignatures);
    }
    if (typeof meta.enableRemandReason === "boolean") {
      setPortalState("enableRemandReason", meta.enableRemandReason);
    }
    if (Array.isArray(meta.sahayaks) && meta.sahayaks.length > 0) {
      const nextSahayaks = (meta.sahayaks as SahayakConfig[]).map((s) => ({
        ...s,
        pin: String(s.pin || DEFAULT_SAHAYAK_PIN),
        signature: String(s.signature || ""),
        enableSignature: s.enableSignature !== false,
        panchayats: Array.isArray(s.panchayats) ? s.panchayats : [],
      }));
      setPortalState("sahayaks", nextSahayaks);
    }
    if (Array.isArray(meta.masterPanchayats) && meta.masterPanchayats.length > 0) {
      fbMetaIsStringPanchayats = typeof meta.masterPanchayats[0] === "string";
      const mergedGps = new Map<string, PanchayatInfo>();
      for (const d of DEFAULT_PANCHAYATS) mergedGps.set(d.code, { ...d });
      const resolveGp = createPanchayatResolver(portalState.masterPanchayats);
      for (const item of meta.masterPanchayats as Array<string | Partial<PanchayatInfo>>) {
        if (typeof item === "string") {
          const canon = resolveGp(item);
          const base = mergedGps.get(canon) || { code: canon, hi: item, jcCode: "", url: "" };
          if (/[\u0900-\u097F]/.test(item) && !base.hi) base.hi = item;
          mergedGps.set(canon, base);
        } else if (item && typeof item === "object" && item.code) {
          const canon = resolveGp(item.code);
          const def = mergedGps.get(canon) || { code: canon, hi: "", jcCode: "", url: "" };
          mergedGps.set(canon, { ...def, ...item, code: canon });
        }
      }
      setPortalState("masterPanchayats", Array.from(mergedGps.values()));
    }
    if (meta.panchayatJobCardCodes && typeof meta.panchayatJobCardCodes === "object") {
      const mapCodes = meta.panchayatJobCardCodes as Record<string, string>;
      const nextGps = unwrap(portalState.masterPanchayats).map((p) => ({ ...p }));
      const resolveGp = createPanchayatResolver(nextGps);
      for (const k of Object.keys(mapCodes)) {
        const canon = resolveGp(k);
        const m = String(mapCodes[k] || "").match(/BH-07-004-(\d{3})/);
        const target = nextGps.find((p) => p.code === canon);
        if (target && m) target.jcCode = m[1];
      }
      setPortalState("masterPanchayats", nextGps);
    }
    if (meta.panchayatVbgramgUrls && typeof meta.panchayatVbgramgUrls === "object") {
      const mapUrls = meta.panchayatVbgramgUrls as Record<string, string>;
      const nextGps = unwrap(portalState.masterPanchayats).map((p) => ({ ...p }));
      const resolveGp = createPanchayatResolver(nextGps);
      for (const k of Object.keys(mapUrls)) {
        const canon = resolveGp(k);
        const u = String(mapUrls[k] || "").trim();
        const target = nextGps.find((p) => p.code === canon);
        if (target && u) target.url = u;
      }
      setPortalState("masterPanchayats", nextGps);
    }
    const mergedVillagePrefs: Record<string, string> = { ...DEFAULT_VILLAGE_JC_PREFIXES };
    if (meta.villageJobCardCodes && typeof meta.villageJobCardCodes === "object") {
      const vMap = meta.villageJobCardCodes as Record<string, string>;
      const resolveGp = createPanchayatResolver(portalState.masterPanchayats);
      for (const k of Object.keys(vMap)) {
        if (k.includes("::")) {
          const [gpPart, vilPart] = k.split("::");
          mergedVillagePrefs[normVillageKey(resolveGp(gpPart), vilPart)] = String(
            vMap[k],
          ).toUpperCase();
        }
      }
    }
    if (meta.villageJobCardPrefixes && typeof meta.villageJobCardPrefixes === "object") {
      Object.assign(mergedVillagePrefs, meta.villageJobCardPrefixes as Record<string, string>);
    }
    setPortalState("villageJobCardPrefixes", mergedVillagePrefs);
  });
  saveConfigToLocal();
}

function getRequestedPanchayatsForCurrentUser(): string[] {
  const auth = portalState.auth;
  if (!auth || auth.role !== "sahayak") return [];
  const sah = getLoggedInSahayak(auth, portalState.sahayaks);
  if (!sah || !Array.isArray(sah.panchayats) || sah.panchayats.length === 0) return [];
  const resolveGp = createPanchayatResolver(portalState.masterPanchayats);
  return sah.panchayats.map((p) => resolveGp(p)).filter(Boolean);
}

async function syncFromD1Api(
  baseUrl: string,
  options: { showToastOnError?: boolean; showToastOnSuccess?: boolean } = {},
): Promise<void> {
  if (syncInFlight) return;
  syncInFlight = true;
  const cleanUrl = normalizeApiBaseUrl(baseUrl) || resolveDefaultApiBaseUrl();
  activeApiBaseUrl = cleanUrl;
  setFbDatabaseUrl(cleanUrl);
  setFbRecordsLoading(true);
  setFbStatusText(
    portalState.records.length > 0
      ? `D1 Sync (${portalState.records.length})...`
      : warmSummaryCache()?.totalRecords
        ? `D1 Sync (${warmSummaryCache()!.totalRecords})...`
        : "D1 Live...",
  );

  try {
    const [metaRes, batchesRes, jcRes] = await Promise.all([
      fetchMetaFromApi(cleanUrl).catch(() => null),
      fetchSharedBatchesFromApi(cleanUrl).catch(() => null),
      fetchJcDirectoryFromApi(cleanUrl).catch(() => null),
    ]);

    if (metaRes) applyMetaFromServer(metaRes);
    if (batchesRes && Object.keys(batchesRes).length > 0) {
      setPortalState("sharedBatches", batchesRes);
      if (portalState.auth?.role === "shared_mobile" && portalState.auth.mobile) {
        const batchEntry = batchesRes[portalState.auth.mobile];
        if (batchEntry && Array.isArray(batchEntry.ids)) {
          saveAuthSession({ ...portalState.auth, allowedIds: batchEntry.ids });
        }
      }
    }
    if (Array.isArray(jcRes) && jcRes.length > 0) {
      setPortalState("jcDirectory", jcRes);
    }

    if (portalState.auth) {
      const panchayats = getRequestedPanchayatsForCurrentUser();
      const rawRecords = await fetchAllBeneficiariesFromApi(cleanUrl, {
        panchayats,
        onPage: (loaded) => {
          setFbStatusText(`D1 Sync (${loaded})...`);
        },
      });
      const masterGps = unwrap(portalState.masterPanchayats);
      const resolveGp = createPanchayatResolver(masterGps);
      const normalized = rawRecords
        .map((r, i) => normalizeRecord({ ...r, _fbKey: r.id || r._fbKey }, i, masterGps, resolveGp))
        .filter((r): r is BeneficiaryRecord => r !== null);

      setFbRemoteRecordCount(normalized.length);
      setPortalState("records", normalized);
      refreshLearnedVillagePrefixes();
      scheduleSaveRecordsToIdb();
      setFbStatusText(`D1 Live (${normalized.length})`);
      if (options.showToastOnSuccess) {
        showToast(`Cloudflare D1 से ${normalized.length} रिकॉर्ड रीलोड हो गए`);
      }
    } else {
      setFbStatusText("D1 Ready");
    }

    setFbConnected(true);
    lastSyncMs = Date.now();
  } catch (err) {
    console.warn("Cloudflare D1 sync error:", err);
    setFbConnected(false);
    setFbStatusText("D1 ऑफ़लाइन");
    if (options.showToastOnError) {
      showToast("Cloudflare D1 API से डेटा लोड करने में त्रुटि आई", "error");
    }
  } finally {
    setFbRecordsLoading(false);
    syncInFlight = false;
  }
}

function attachFreshnessListeners(): void {
  if (lifecycleListenersAttached || typeof window === "undefined") return;
  lifecycleListenersAttached = true;

  const maybeRefresh = () => {
    if (!portalState.auth) return;
    if (document.visibilityState && document.visibilityState !== "visible") return;
    if (Date.now() - lastSyncMs < MIN_RESYNC_COOLDOWN_MS) return;
    void syncFromD1Api(activeApiBaseUrl, { showToastOnError: false });
  };

  document.addEventListener("visibilitychange", maybeRefresh);
  window.addEventListener("online", maybeRefresh);
}

export function initFirebaseFromUrl(rawUrl: string): void {
  const url = normalizeApiBaseUrl(rawUrl) || resolveDefaultApiBaseUrl();
  ensurePreconnect(url);
  activeApiBaseUrl = url;
  setFbDatabaseUrl(url);
  attachFreshnessListeners();
  void syncFromD1Api(url, { showToastOnError: false });
}

export function scheduleFirebaseMetaPush(): void {
  if (fbMetaTimer) clearTimeout(fbMetaTimer);
  fbMetaTimer = setTimeout(() => {
    const metaPatch: Record<string, unknown> = {
      masterPin: portalState.masterPin || DEFAULT_MASTER_PIN,
      superMasterPin: portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN,
      publicPin: portalState.publicPin || DEFAULT_PUBLIC_PIN,
      showSahayakActionTabs: Boolean(portalState.showSahayakActionTabs),
      sahayaks: unwrap(portalState.sahayaks),
      supervisorName: portalState.supervisorName || "पंकज कुमार",
      supervisorSignature: portalState.supervisorSignature || "",
      bdoSignature: portalState.bdoSignature || "",
      ddcSignature: portalState.ddcSignature || "",
      enableSupervisorSignature: portalState.enableSupervisorSignature !== false,
      enableBdoSignature: portalState.enableBdoSignature !== false,
      enableDdcSignature: portalState.enableDdcSignature !== false,
      enableSahayakSignature: portalState.enableSahayakSignature !== false,
      enableDigitalSignatures: Boolean(portalState.enableDigitalSignatures),
      enableRemandReason: portalState.enableRemandReason !== false,
      villageJobCardPrefixes: unwrap(portalState.villageJobCardPrefixes),
      updatedAt: Date.now(),
    };
    if (!fbMetaIsStringPanchayats) {
      metaPatch.masterPanchayats = unwrap(portalState.masterPanchayats);
    }
    void patchMetaInApi(activeApiBaseUrl, metaPatch).catch((err) =>
      console.warn("Meta push failed:", err),
    );
  }, 250);
}

export function pushSingleRecordToFirebase(record: BeneficiaryRecord): void {
  if (!record) return;
  const plain = toPlainRecord(record);
  const id = plain.id || plain._fbKey || plain.regNo;
  if (!id) return;
  void patchBeneficiaryInApi(activeApiBaseUrl, id, plain)
    .then(() => {
      setFbConnected(true);
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : "";
      if (/not found/i.test(msg)) {
        void bulkUpsertBeneficiariesToApi(activeApiBaseUrl, [plain]).catch((e) =>
          console.warn("Single record upsert fallback failed:", e),
        );
        return;
      }
      console.warn("Single record PATCH failed:", err);
    });
}

export async function pushRecordsBatchToFirebase(
  recordsList: BeneficiaryRecord[],
  mode: BulkUpsertMode = "replace",
): Promise<void> {
  if (recordsList.length === 0) return;
  const plainList = recordsList.map(toPlainRecord);
  await bulkUpsertBeneficiariesToApi(activeApiBaseUrl, plainList, undefined, { mode })
    .then(() => {
      setFbConnected(true);
    })
    .catch((err) => console.warn("Batch upsert warning:", err));
}

export async function pushAllRecordsToFirebase(
  options: { mode?: BulkUpsertMode } = {},
): Promise<BulkUpsertResponse | null> {
  const mode: BulkUpsertMode = options.mode ?? "merge";
  const total = portalState.records.length;
  if (total === 0) {
    showToast("सिंक करने के लिए कोई रिकॉर्ड नहीं है", "warn");
    return null;
  }

  setPortalState("syncOverlay", {
    open: true,
    title: "Cloudflare D1 सिंक जारी है...",
    sub: "कृपया पेज बंद न करें",
    percent: 0,
  });

  try {
    scheduleFirebaseMetaPush();
    const plainRecords = unwrap(portalState.records).map(toPlainRecord);
    const result = await bulkUpsertBeneficiariesToApi(
      activeApiBaseUrl,
      plainRecords,
      (done, all) => {
        const percent = Math.round((done / all) * 100);
        setPortalState("syncOverlay", {
          open: true,
          title: "Cloudflare D1 सिंक जारी है...",
          sub: `${done} / ${all} लाभुक सुरक्षित रूप से सिंक हो रहे हैं...`,
          percent,
        });
      },
      { mode },
    );
    setFbConnected(true);
    setFbRemoteRecordCount(total);
    setFbStatusText(`D1 Live (${total})`);
    showToast(
      `☁️ सभी ${result.upserted} रिकॉर्ड Cloudflare D1 पर सुरक्षित सेव हो गए${result.skipped > 0 ? ` (${result.skipped} छूटे)` : ""}!`,
    );
    return result;
  } catch (err) {
    console.error("Bulk D1 sync error:", err);
    showToast("Cloudflare D1 सिंक में त्रुटि आई — कृपया इंटरनेट चेक करें", "error");
    return null;
  } finally {
    setPortalState("syncOverlay", { open: false, title: "", sub: "", percent: 0 });
  }
}

export async function reloadFromFirebase(): Promise<void> {
  await syncFromD1Api(activeApiBaseUrl, { showToastOnError: true, showToastOnSuccess: true });
}

export async function deleteBeneficiaryRecord(recId: string): Promise<boolean> {
  if (!isSuperMasterUser(portalState.auth)) {
    showToast("⚠️ केवल सुपर मास्टर एडमिन ही रिकॉर्ड डिलीट कर सकते हैं", "warn");
    return false;
  }
  const idx = portalState.records.findIndex((r) => r.id === recId);
  if (idx < 0) return false;
  const target = toPlainRecord(portalState.records[idx]);
  setPortalState(
    "records",
    unwrap(portalState.records).filter((r) => r.id !== recId),
  );
  setFbRemoteRecordCount(Math.max(0, fbRemoteRecordCount() - 1));
  saveStateToLocal();

  try {
    await deleteBeneficiaryFromApi(activeApiBaseUrl, recId);
    setFbConnected(true);
    setFbStatusText(`D1 Live (${portalState.records.length})`);
    showToast(`🗑️ ${target.name || target.regNo} का रिकॉर्ड हटाया गया`, "info");
    return true;
  } catch (err) {
    console.error("Delete beneficiary failed:", err);
    setPortalState("records", [...unwrap(portalState.records), target]);
    saveStateToLocal();
    showToast("रिकॉर्ड डिलीट करने में त्रुटि आई", "error");
    return false;
  }
}

function mutateRecordById(
  recId: string,
  mutator: (draft: BeneficiaryRecord) => BeneficiaryRecord,
  withUndo = true,
): BeneficiaryRecord | null {
  const idx = portalState.records.findIndex((r) => r.id === recId);
  if (idx < 0) return null;
  const previous = toPlainRecord(portalState.records[idx]);
  const updated = mutator(toPlainRecord(previous));

  if (withUndo) {
    setActiveUndoHandler(() => {
      setPortalState("records", (r) => r.id === previous.id, previous);
      saveStateToLocal();
      pushSingleRecordToFirebase(previous);
      showToast("पिछला बदलाव वापस (Undo) हो गया", "info");
    });
  }

  setPortalState("records", idx, updated);
  saveStateToLocal();
  pushSingleRecordToFirebase(updated);
  return updated;
}

export function openSanctionModal(recId: string, markEligible = false, draftRemarks = ""): void {
  setPortalState("sanctionModal", { open: true, recId, markEligible, draftRemarks });
}

export function closeSanctionModal(): void {
  setPortalState("sanctionModal", {
    open: false,
    recId: "",
    markEligible: false,
    draftRemarks: "",
  });
}

export function updateRecordStatus(
  recId: string,
  newStatus: VerificationStatus,
  draftRemarks = "",
): void {
  if (isReadOnlyUser(portalState.auth)) return;
  if (newStatus === "eligible") {
    openSanctionModal(recId, true, cleanRemarksText(draftRemarks));
    return;
  }

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const prevStatus = rec.status;
    const prevRemarks = rec.remarks;
    const cleanedRem = cleanRemarksText(draftRemarks) || rec.remarks;
    let next: BeneficiaryRecord = { ...rec };
    if (prevStatus !== newStatus || cleanedRem !== prevRemarks) {
      const action =
        newStatus === "pending"
          ? "लंबित (Pending) में वापस भेजा गया"
          : newStatus === "ineligible"
            ? `अयोग्य सत्यापित${cleanedRem ? ` (${cleanedRem})` : ""}`
            : `अस्थाई पलायन मार्क${cleanedRem ? ` (${cleanedRem})` : ""}`;
      next = appendRecordActivity(rec, { by: actor, at: stamp, action });
    }
    next.status = newStatus;
    next.editCount = (Number(next.editCount) || 0) + 1;
    if (newStatus === "pending") {
      next.verifiedDate = "";
      next.rejectionReason = "";
      next.rejectionExported = false;
      next.sentToDrda = false;
      next.drdaSentDate = "";
      next.drdaSentBy = "";
      next.districtSanctioned = false;
      next.updatedBy = actor;
      next.updatedTime = timeStr;
    } else {
      next.remarks = cleanedRem;
      if (newStatus === "ineligible") {
        next.rejectionReason = cleanedRem;
        next.rejectionExported = false;
        next.sentToDrda = false;
        next.districtSanctioned = false;
      }
      next.verifiedDate = dateStr;
      next.updatedBy = actor;
      next.updatedTime = timeStr;
    }
    return next;
  });

  if (updated) {
    const labelMap: Record<VerificationStatus, string> = {
      eligible: "योग्य",
      ineligible: "अयोग्य",
      migrated: "अस्थाई पलायन",
      pending: "लंबित",
    };
    showToast(
      `${updated.name || updated.regNo} — स्थिति "${labelMap[newStatus]}" अपडेट हो गई`,
      "success",
      true,
    );
  }
}

export function saveRecordIneligibleReason(
  recId: string,
  reasonText: string,
): BeneficiaryRecord | null {
  if (isReadOnlyUser(portalState.auth)) return null;
  const cleaned = cleanRemarksText(reasonText);
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;

  const updated = mutateRecordById(recId, (rec) => {
    const prevReason = cleanRemarksText(rec.rejectionReason || rec.remarks);
    const next: BeneficiaryRecord =
      prevReason !== cleaned
        ? appendRecordActivity(rec, {
            by: actor,
            at: stamp,
            action: cleaned ? `अयोग्यता कारण अपडेट: ${cleaned}` : "अयोग्यता कारण हटाया गया",
          })
        : { ...rec };

    return {
      ...next,
      rejectionReason: cleaned,
      remarks: cleaned,
      editCount: (Number(next.editCount) || 0) + (prevReason !== cleaned ? 1 : 0),
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });

  if (updated) {
    showToast(
      cleaned
        ? `✅ ${updated.name || updated.regNo} — अयोग्यता कारण सेव हो गया`
        : `${updated.name || updated.regNo} — अयोग्यता कारण साफ़ किया गया`,
      "success",
      true,
    );
  }
  return updated;
}

export async function bulkSaveIneligibleReason(
  recIds: string[],
  reasonText: string,
): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const cleaned = cleanRemarksText(reasonText);
  if (!cleaned) {
    showToast("कृपया पहले अयोग्यता कारण चुनें या लिखें", "warn");
    return;
  }
  const idSet = new Set(recIds);
  if (idSet.size === 0) return;

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => idSet.has(r.id),
    (r) => {
      const prevReason = cleanRemarksText(r.rejectionReason || r.remarks);
      const logged =
        prevReason !== cleaned
          ? appendRecordActivity(r, {
              by: actor,
              at: stamp,
              action: `अयोग्यता कारण अपडेट: ${cleaned}`,
            })
          : { ...r };
      const next: BeneficiaryRecord = {
        ...logged,
        rejectionReason: cleaned,
        remarks: cleaned,
        editCount: (Number(logged.editCount) || 0) + (prevReason !== cleaned ? 1 : 0),
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );

  if (changed.length > 0) {
    saveStateToLocal();
    await pushRecordsBatchToFirebase(changed);
    showToast(`✅ ${changed.length} लाभुकों में अयोग्यता कारण सेव हो गया!`);
  }
}

export function saveSanctionModalDetails(input: {
  recId: string;
  markEligible: boolean;
  priorityOrder: string;
  aadhaarNo: string;
  mobile?: string;
  khataKhesra: string;
  chauhaddiNorth: string;
  chauhaddiSouth: string;
  chauhaddiEast: string;
  chauhaddiWest: string;
  remarks: string;
}): BeneficiaryRecord | null {
  const digits = input.aadhaarNo.replace(/\D/g, "");
  if (digits.length > 0 && digits.length !== 12) {
    showToast("⚠️ आधार संख्या दर्ज करने पर पूरे 12 अंक होने चाहिए (या खाली छोड़ दें)", "warn");
    return null;
  }
  const formattedAadhaar =
    digits.length === 12
      ? `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`
      : input.aadhaarNo.trim();

  const mobDigits = (input.mobile ?? "").replace(/\D/g, "");
  if (input.mobile !== undefined && mobDigits.length > 0 && mobDigits.length !== 10) {
    showToast("⚠️ मोबाइल नंबर दर्ज करने पर पूरे 10 अंक होने चाहिए (या खाली छोड़ दें)", "warn");
    return null;
  }

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  return mutateRecordById(input.recId, (rec) => {
    const prevPrio = String(rec.priorityOrder || "").trim();
    const prevAadhaar = String(rec.aadhaarNo || "").trim();
    const prevMobile = String(rec.mobile || "").replace(/\D/g, "");
    const prevKhata = String(rec.khataKhesra || "").trim();
    const prevN = String(rec.chauhaddiNorth || "").trim();
    const prevS = String(rec.chauhaddiSouth || "").trim();
    const prevE = String(rec.chauhaddiEast || "").trim();
    const prevW = String(rec.chauhaddiWest || "").trim();
    const prevRemarks = String(rec.remarks || "").trim();
    const prevStatus = rec.status;

    const nextPrio = input.priorityOrder.trim();
    const nextMobile =
      input.mobile !== undefined
        ? mobDigits.length === 10
          ? mobDigits
          : ""
        : String(rec.mobile || "");
    const nextKhata = input.khataKhesra.trim();
    const nextN = input.chauhaddiNorth.trim();
    const nextS = input.chauhaddiSouth.trim();
    const nextE = input.chauhaddiEast.trim();
    const nextW = input.chauhaddiWest.trim();
    const finalRemarks = input.markEligible
      ? input.remarks.trim() || rec.remarks || "योग्य"
      : input.remarks.trim();

    const filledLabels: string[] = [];
    const updatedLabels: string[] = [];
    const trackDiff = (label: string, prevVal: string, nextVal: string) => {
      if (prevVal === nextVal) return;
      if (!prevVal && nextVal) filledLabels.push(label);
      else updatedLabels.push(label);
    };

    trackDiff("आधार", prevAadhaar, formattedAadhaar);
    if (input.mobile !== undefined) {
      trackDiff("मोबाइल", prevMobile, mobDigits.length === 10 ? mobDigits : "");
    }
    trackDiff("खाता/खेसरा", prevKhata, nextKhata);
    const hadChauhaddi = Boolean(prevN || prevS || prevE || prevW);
    const hasChauhaddi = Boolean(nextN || nextS || nextE || nextW);
    if (prevN !== nextN || prevS !== nextS || prevE !== nextE || prevW !== nextW) {
      if (!hadChauhaddi && hasChauhaddi) filledLabels.push("चौहद्दी");
      else updatedLabels.push("चौहद्दी");
    }
    trackDiff("Priority No.", prevPrio, nextPrio);

    const hasCoreFieldChange = filledLabels.length > 0 || updatedLabels.length > 0;
    const remarksChanged =
      finalRemarks !== prevRemarks &&
      !(
        input.markEligible &&
        prevStatus !== "eligible" &&
        prevRemarks === "" &&
        finalRemarks === "योग्य"
      );

    let detailPart = "";
    if (filledLabels.length > 0 && updatedLabels.length > 0) {
      detailPart = `डेटा फिल (${filledLabels.join(", ")}) व अपडेट (${updatedLabels.join(", ")})`;
    } else if (filledLabels.length > 0) {
      detailPart = `डेटा फिल (${filledLabels.join(", ")})`;
    } else if (updatedLabels.length > 0) {
      detailPart = `डेटा अपडेट (${updatedLabels.join(", ")})`;
    } else if (remarksChanged) {
      detailPart = "टिप्पणी अपडेट";
    }

    const becameEligible = input.markEligible && prevStatus !== "eligible";
    const action = becameEligible
      ? detailPart
        ? `योग्य सत्यापित व ${detailPart}`
        : "योग्य सत्यापित"
      : detailPart;

    const hasCoreDetails = Boolean(
      formattedAadhaar || nextN || nextS || nextE || nextW || nextKhata,
    );
    const mobileAddedOrChanged = Boolean(mobDigits && mobDigits !== prevMobile);

    const next: BeneficiaryRecord = action
      ? appendRecordActivity(
          rec,
          { by: actor, at: stamp, action },
          { markDataFilled: hasCoreFieldChange },
        )
      : { ...rec };

    next.priorityOrder = nextPrio;
    next.aadhaarNo = formattedAadhaar;
    if (input.mobile !== undefined) {
      next.mobile = nextMobile;
    }
    next.khataKhesra = nextKhata;
    next.chauhaddiNorth = nextN;
    next.chauhaddiSouth = nextS;
    next.chauhaddiEast = nextE;
    next.chauhaddiWest = nextW;
    if (input.markEligible) {
      next.remarks = finalRemarks;
      next.status = "eligible";
      next.verifiedDate = dateStr;
      next.sanctionExported = false;
      next.detailsFilled = Boolean(next.detailsFilled || hasCoreDetails || mobileAddedOrChanged);
    } else {
      const remTrim = input.remarks.trim();
      const hasPendingRemark = next.status === "pending" && Boolean(remTrim) && remTrim !== "योग्य";
      next.remarks = remTrim;
      next.detailsFilled = Boolean(hasCoreDetails || mobDigits || hasPendingRemark);
    }
    next.editCount = (Number(next.editCount) || 0) + 1;
    next.updatedBy = actor;
    next.updatedTime = timeStr;
    return next;
  });
}

export function saveRecordKhataKhesra(recId: string, rawVal: string): boolean {
  if (isReadOnlyUser(portalState.auth)) return false;
  const val = rawVal.trim();
  if (!val) {
    showToast("कृपया खाता / खेसरा नंबर दर्ज करें", "warn");
    return false;
  }
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const prevVal = String(rec.khataKhesra || "").trim();
    const next =
      prevVal !== val
        ? appendRecordActivity(
            rec,
            {
              by: actor,
              at: stamp,
              action: hasKhataKhesraValue(prevVal)
                ? `खाता/खेसरा अपडेट (${val})`
                : `खाता/खेसरा डेटा फिल (${val})`,
            },
            { markDataFilled: true },
          )
        : { ...rec };
    return {
      ...next,
      khataKhesra: val,
      detailsFilled: true,
      editCount: (Number(rec.editCount) || 0) + 1,
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    showToast(`✅ ${updated.name || updated.regNo} — खाता/खेसरा सेव हो गया: ${val}`, "success", true);
    return true;
  }
  return false;
}

export async function sendRecordsToDrda(recordsToSend: BeneficiaryRecord[]): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const targetIds = new Set(
    recordsToSend
      .filter(
        (r) =>
          (r.status === "eligible" || r.status === "pending") &&
          !r.sentToDrda &&
          !r.districtSanctioned,
      )
      .map((r) => r.id),
  );
  if (targetIds.size === 0) {
    showToast("कृपया पहले कम से कम एक पात्र (योग्य / लंबित) लाभुक चुनें", "warn");
    return;
  }

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action:
          r.status === "pending" ? "योग्य मार्क व Sent to DRDA भेजा गया" : "Sent to DRDA भेजा गया",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        status: r.status === "pending" ? "eligible" : r.status,
        verifiedDate: r.verifiedDate || dateStr,
        remarks: r.remarks || "योग्य",
        holdFromDrda: false,
        holdReason: "",
        holdDate: "",
        sentToDrda: true,
        drdaSentDate: dateStr,
        drdaSentBy: actor,
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("selectedSanctionIds", (prev) => prev.filter((id) => !targetIds.has(id)));
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(`📤 ${changed.length} लाभुक सफलतापूर्वक Sent to DRDA में भेज दिए गए!`);
}

export function rollbackRecordFromDrda(recId: string): void {
  if (!isSuperMasterUser(portalState.auth)) {
    showToast("⚠️ केवल सुपर मास्टर अथॉरिटी ही DRDA से वापस ला सकते हैं", "warn");
    return;
  }
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const logged = appendRecordActivity(rec, {
      by: actor,
      at: stamp,
      action: "DRDA से वापस लाया गया",
    });
    return {
      ...logged,
      sentToDrda: false,
      drdaSentDate: "",
      drdaSentBy: "",
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    showToast(`↩ ${updated.name || updated.regNo} को DRDA से वापस लाया गया`, "info", true);
  }
}

export async function rollbackSelectedFromDrda(): Promise<void> {
  if (!isSuperMasterUser(portalState.auth)) {
    showToast("⚠️ केवल सुपर मास्टर अथॉरिटी ही DRDA से वापस ला सकते हैं", "warn");
    return;
  }
  const selectedSet = new Set(portalState.selectedSanctionIds);
  const targets = filteredRecords().filter(
    (r) => Boolean(r.sentToDrda) && !r.districtSanctioned && selectedSet.has(r.id),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले DRDA सूची में लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: "DRDA से वापस लाया गया",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        sentToDrda: false,
        drdaSentDate: "",
        drdaSentBy: "",
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("selectedSanctionIds", []);
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(`↩ ${changed.length} लाभुक एक साथ DRDA से वापस लाए गए!`);
}

export function holdRecordFromDrda(recId: string): void {
  if (isReadOnlyUser(portalState.auth)) return;
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const issues = get8PointIssuesForRecord(rec);
    const autoReason =
      issues.length > 0 ? issues.join(", ") : rec.eligSanctionNote || "8-पॉइंट इश्यू / दस्तावेज़ लंबित";
    const logged = appendRecordActivity(rec, {
      by: actor,
      at: stamp,
      action: `Hold सूची में रखा गया (${autoReason})`,
    });
    return {
      ...logged,
      holdFromDrda: true,
      holdReason: autoReason,
      holdDate: dateStr,
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    showToast(`⏸ ${updated.name || updated.regNo} को Hold सूची में रखा गया`, "warn", true);
  }
}

export function releaseRecordFromHold(recId: string): void {
  if (isReadOnlyUser(portalState.auth)) return;
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const logged = appendRecordActivity(rec, {
      by: actor,
      at: stamp,
      action: "Hold से सत्यापित में वापस लाया गया",
    });
    return {
      ...logged,
      holdFromDrda: false,
      holdReason: "",
      holdDate: "",
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    showToast(
      `↩ ${updated.name || updated.regNo} को Hold से हटाकर सत्यापित सूची में वापस लाया गया`,
      "success",
      true,
    );
  }
}

export async function holdSelectedFromDrda(): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const sel = new Set(portalState.selectedSanctionIds);
  const targets = filteredRecords().filter(
    (r) =>
      (r.status === "eligible" || r.status === "pending") &&
      !r.sentToDrda &&
      !r.holdFromDrda &&
      !r.districtSanctioned &&
      sel.has(r.id),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले Hold में भेजने के लिए लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const issues = get8PointIssuesForRecord(r);
      const autoReason =
        issues.length > 0 ? issues.join(", ") : r.eligSanctionNote || "8-पॉइंट इश्यू / दस्तावेज़ लंबित";
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: `Hold सूची में रखा गया (${autoReason})`,
      });
      const next: BeneficiaryRecord = {
        ...logged,
        holdFromDrda: true,
        holdReason: autoReason,
        holdDate: dateStr,
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("selectedSanctionIds", []);
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(`⏸ ${changed.length} लाभुक एक साथ Hold सूची में भेजे गए!`);
}

export async function releaseSelectedFromHold(): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const sel = new Set(portalState.selectedSanctionIds);
  const targets = filteredRecords().filter(
    (r) => Boolean(r.holdFromDrda) && !r.sentToDrda && !r.districtSanctioned && sel.has(r.id),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले Hold सूची में लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: "Hold से सत्यापित में वापस लाया गया",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        holdFromDrda: false,
        holdReason: "",
        holdDate: "",
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("selectedSanctionIds", []);
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(`↩ ${changed.length} लाभुक एक साथ Hold से सत्यापित सूची में वापस लाए गए!`);
}

export async function returnSelectedToPending(): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const selS = new Set(portalState.selectedSanctionIds);
  const selR = new Set(portalState.selectedRejectionIds);
  const targets = filteredRecords().filter(
    (r) =>
      r.status !== "pending" &&
      !r.sentToDrda &&
      !r.districtSanctioned &&
      (selS.has(r.id) || selR.has(r.id)),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले कम से कम एक लाभुक को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: "लंबित (Pending) में वापस भेजा गया",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        status: "pending",
        verifiedDate: "",
        rejectionReason: "",
        rejectionExported: false,
        holdFromDrda: false,
        holdReason: "",
        holdDate: "",
        sentToDrda: false,
        drdaSentDate: "",
        drdaSentBy: "",
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("selectedSanctionIds", []);
  setPortalState("selectedRejectionIds", []);
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(`↩ ${changed.length} लाभुक एक साथ लंबित (Pending) सूची में भेजे गए!`);
}

export function saveRecordJobCard(recId: string, rawVal: string): boolean {
  if (isReadOnlyUser(portalState.auth)) return false;
  const val = rawVal.trim().toUpperCase();
  if (!hasActualJobCard(val)) {
    showToast("कृपया पूरा जॉब कार्ड नंबर दर्ज करें (सिर्फ प्रीफ़िक्स नहीं)", "warn");
    return false;
  }
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const prevJc = String(rec.jobCard || "")
      .trim()
      .toUpperCase();
    const next =
      prevJc !== val
        ? appendRecordActivity(
            rec,
            {
              by: actor,
              at: stamp,
              action: hasActualJobCard(prevJc)
                ? `जॉब कार्ड अपडेट (${val})`
                : `जॉब कार्ड डेटा फिल (${val})`,
            },
            { markDataFilled: true },
          )
        : { ...rec };
    return {
      ...next,
      jobCard: val,
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    setPortalState("editingTableRows", (prev) => prev.filter((id) => id !== recId));
    refreshLearnedVillagePrefixes();
    saveStateToLocal();
    showToast(`✅ जॉब कार्ड सेव हो गया: ${val}`, "success", true);
    return true;
  }
  return false;
}

export function clearRecordJobCard(recId: string): void {
  if (isReadOnlyUser(portalState.auth)) return;
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const updated = mutateRecordById(recId, (rec) => {
    const prevJc = String(rec.jobCard || "").trim();
    const next = prevJc
      ? appendRecordActivity(rec, {
          by: actor,
          at: stamp,
          action: `जॉब कार्ड हटाया गया (${prevJc})`,
        })
      : { ...rec };
    return {
      ...next,
      jobCard: "",
      updatedBy: actor,
      updatedTime: timeStr,
    };
  });
  if (updated) {
    refreshLearnedVillagePrefixes();
    saveStateToLocal();
    showToast("जॉब कार्ड हटाया गया", "info", true);
  }
}

export async function bulkSaveJobCardMap(
  entries: Array<{ recId: string; value: string }>,
): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const validMap = new Map<string, string>();
  let skipped = 0;

  for (const item of entries) {
    const val = item.value.trim().toUpperCase();
    if (hasActualJobCard(val)) {
      validMap.set(item.recId, val);
    } else {
      skipped++;
    }
  }

  if (validMap.size === 0) {
    showToast("कृपया कम से कम एक पंक्ति में पूरा जॉब कार्ड नंबर भरें", "warn");
    return;
  }

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const stamp = `${todayFormatted()} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => validMap.has(r.id),
    (r) => {
      const val = validMap.get(r.id)!;
      const prevJc = String(r.jobCard || "")
        .trim()
        .toUpperCase();
      const logged =
        prevJc !== val
          ? appendRecordActivity(
              r,
              {
                by: actor,
                at: stamp,
                action: hasActualJobCard(prevJc)
                  ? `जॉब कार्ड अपडेट (${val})`
                  : `जॉब कार्ड डेटा फिल (${val})`,
              },
              { markDataFilled: true },
            )
          : { ...r };
      const next: BeneficiaryRecord = {
        ...logged,
        jobCard: val,
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  setPortalState("editingTableRows", (prev) => prev.filter((id) => !validMap.has(id)));
  refreshLearnedVillagePrefixes();
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
  showToast(
    `✅ ${changed.length} जॉब कार्ड एक साथ सेव हो गए${skipped > 0 ? ` (${skipped} अधूरे छोड़े गए)` : ""}`,
  );
}

export function setDistrictSanctionFlag(recIds: string[], flag: boolean): void {
  if (!isMasterUser(portalState.auth) && !isSuperMasterUser(portalState.auth)) return;
  const targetSet = new Set(recIds);
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const stamp = `${dateStr} ${timeStr}`;
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetSet.has(r.id),
    (r) => {
      const logged = appendRecordActivity(r, {
        by: actor,
        at: stamp,
        action: flag ? "जिला स्वीकृत मार्क" : "जिला स्वीकृति हटाई गई",
      });
      const next: BeneficiaryRecord = {
        ...logged,
        districtSanctioned: flag,
        sentToDrda: flag ? true : r.sentToDrda,
        holdFromDrda: flag ? false : r.holdFromDrda,
        status: flag && r.status === "pending" ? "eligible" : r.status,
        verifiedDate: flag ? r.verifiedDate || dateStr : r.verifiedDate,
        remarks: flag ? r.remarks || "योग्य" : r.remarks,
        updatedBy: actor,
        updatedTime: timeStr,
      };
      changed.push(next);
      return next;
    },
  );
  if (flag) {
    setPortalState("selectedSanctionIds", (prev) => prev.filter((id) => !targetSet.has(id)));
  } else {
    setPortalState("selectedSanctionedIds", (prev) => prev.filter((id) => !targetSet.has(id)));
  }
  saveStateToLocal();
  void pushRecordsBatchToFirebase(changed);
  if (changed.length > 0) {
    showToast(
      flag
        ? `🏛️ ${changed.length} लाभुक जिला से स्वीकृत मार्क हुए — Sent to DRDA से घट गए`
        : `↩ ${changed.length} लाभुकों की जिला स्वीकृति हटाई गई`,
      flag ? "success" : "info",
    );
  }
}

export async function markSanctionExported(recordsList: BeneficiaryRecord[]): Promise<void> {
  const ids = new Set(recordsList.filter((r) => !r.sanctionExported).map((r) => r.id));
  if (ids.size === 0) return;
  const changed: BeneficiaryRecord[] = [];
  setPortalState(
    "records",
    (r) => ids.has(r.id),
    (r) => {
      const next = { ...r, sanctionExported: true };
      changed.push(next);
      return next;
    },
  );
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
}

export async function markRejectionExported(recordsList: BeneficiaryRecord[]): Promise<void> {
  const ids = new Set(recordsList.filter((r) => !r.rejectionExported).map((r) => r.id));
  if (ids.size === 0) return;
  const changed: BeneficiaryRecord[] = [];
  setPortalState(
    "records",
    (r) => ids.has(r.id),
    (r) => {
      const next = { ...r, rejectionExported: true };
      changed.push(next);
      return next;
    },
  );
  saveStateToLocal();
  await pushRecordsBatchToFirebase(changed);
}

export async function runSafeDedupeCleanup(): Promise<void> {
  const { keepList, removeList } = analyzeDuplicates(portalState.records);
  if (removeList.length === 0) {
    showToast("कोई डुप्लिकेट या अतिरिक्त रिकॉर्ड नहीं मिला");
    return;
  }

  setPortalState("syncOverlay", {
    open: true,
    title: "सुरक्षित डुप्लिकेट सफाई जारी है...",
    sub: `${removeList.length} अतिरिक्त / डुप्लिकेट प्रविष्टियाँ हटाई जा रही हैं...`,
    percent: 15,
  });

  try {
    const keepIds = new Set<string>();
    const cleanedKeep = keepList.map((r) => {
      const plain = toPlainRecord(r);
      const id = plain.id || getFirebaseKeyForRecord(plain);
      if (id) keepIds.add(id);
      return { ...plain, id, _fbKey: id };
    });

    const removeIds = removeList
      .map((rem) => rem.record.id || rem.record._fbKey)
      .filter((id): id is string => Boolean(id) && !keepIds.has(id));

    setFbRemoteRecordCount(cleanedKeep.length);
    setPortalState("records", cleanedKeep);
    refreshLearnedVillagePrefixes();
    scheduleSaveRecordsToIdb();

    if (removeIds.length > 0) {
      await bulkDeleteBeneficiariesFromApi(activeApiBaseUrl, removeIds);
    }
    setPortalState("syncOverlay", "percent", 55);
    if (cleanedKeep.length > 0) {
      await bulkUpsertBeneficiariesToApi(
        activeApiBaseUrl,
        cleanedKeep,
        (done, all) => {
          const pct = Math.min(100, 55 + Math.round((done / all) * 45));
          setPortalState("syncOverlay", "percent", pct);
        },
        { mode: "replace" },
      );
    }

    setFbStatusText(`D1 Live (${cleanedKeep.length})`);
    setPortalState("dedupeModalOpen", false);
    showToast(`🧹 ${removeList.length} डुप्लिकेट हटे — ${cleanedKeep.length} शुद्ध लाभुक सुरक्षित!`);
  } catch (err) {
    console.error("Dedupe cleanup failed:", err);
    showToast("सफाई में त्रुटि आई — कृपया दोबारा प्रयास करें", "error");
  } finally {
    setPortalState("syncOverlay", { open: false, title: "", sub: "", percent: 0 });
  }
}

export async function saveSharedMobileBatch(
  mobile: string,
  label: string,
  ids: string[],
): Promise<void> {
  const sharedBatch: SharedBatch = {
    mobile,
    label,
    ids,
    updatedAt: Date.now(),
    updatedBy: getActorName(portalState.auth, portalState.sahayaks),
  };
  setPortalState("sharedBatches", mobile, sharedBatch);
  await putSharedBatchToApi(activeApiBaseUrl, mobile, sharedBatch);
}

export async function pushJcDirectoryToFirebase(entries: JobCardDirectoryEntry[]): Promise<void> {
  const merged = new Map<string, JobCardDirectoryEntry>();
  for (const d of portalState.jcDirectory) merged.set(d.jobCard, d);
  for (const d of entries) merged.set(d.jobCard, d);
  const nextDir = Array.from(merged.values());
  setPortalState("jcDirectory", nextDir);
  saveStateToLocal();

  if (nextDir.length > 0) {
    await bulkUpsertJcDirectoryToApi(activeApiBaseUrl, nextDir).catch((err) =>
      console.warn("JC Directory push warning:", err),
    );
  }
}

export function toggleSelectionId(
  key:
    | "selectedSanctionIds"
    | "selectedRejectionIds"
    | "selectedSanctionedIds"
    | "selectedShareIds"
    | "editingTableRows",
  id: string,
): void {
  setPortalState(key, (prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
}

export function setSelectionIds(
  key:
    | "selectedSanctionIds"
    | "selectedRejectionIds"
    | "selectedSanctionedIds"
    | "selectedShareIds"
    | "editingTableRows",
  ids: string[],
): void {
  setPortalState(key, Array.from(new Set(ids)));
}

export function resetFilters(): void {
  const sah = getLoggedInSahayak(portalState.auth, portalState.sahayaks);
  setPortalState("filters", {
    sahayak: sah ? sah.id : "ALL",
    panchayat: "ALL",
    village: "ALL",
    category: "ALL",
    jobCard: "ALL",
    search: "",
  });
  setPortalState("pages", {
    pending: 1,
    verified: 1,
    noKhata: 1,
    hold: 1,
    drda: 1,
    sanctioned: 1,
    jctable: 1,
  });
}

export function getVbgramgUrlForRecord(gpCode: string, jcHint = ""): string {
  return getPanchayatVbgramgUrl(gpCode, jcHint, portalState.masterPanchayats);
}

export function bootstrapPortal(): void {
  if (initialized) return;
  initialized = true;
  bootStartMs = typeof performance !== "undefined" ? performance.now() : 0;

  const fbUrl = getSavedFirebaseDatabaseUrl();
  const savedSession = loadAuthSession();
  const urlParams = new URLSearchParams(window.location.search);
  const sharedMobParam = String(urlParams.get("shareMobile") || "").replace(/\D/g, "");

  loadStateFromLocal(fbUrl, savedSession);

  batch(() => {
    if (sharedMobParam.length === 10) {
      setPortalState("authTab", "public");
      setPrefillShareMobile(sharedMobParam);
    }
    if (savedSession) {
      setPortalState("auth", savedSession);
      const sah = getLoggedInSahayak(savedSession, portalState.sahayaks);
      if (savedSession.role === "sahayak" && sah) {
        setPortalState("filters", "sahayak", sah.id);
      }
    }
    if (portalState.records.length > 0) {
      refreshLearnedVillagePrefixes();
    }
  });

  if (typeof performance !== "undefined") {
    const syncBootMs = (performance.now() - bootStartMs).toFixed(2);
    console.info(
      `[PMAYG Perf] Sync boot + localStorage paint in ${syncBootMs}ms (warmCache: ${
        warmSummaryCache()?.totalRecords ?? portalState.records.length
      } records)`,
    );
  }

  // Parallel background initialization: IDB hydration + Cloudflare D1 Worker API sync run concurrently
  void loadRecordsCacheFromIdb(fbUrl);
  initFirebaseFromUrl(fbUrl);
}

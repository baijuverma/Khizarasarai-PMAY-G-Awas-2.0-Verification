import { getApps, initializeApp } from "firebase/app";
import {
  get,
  getDatabase,
  onValue,
  ref,
  set,
  update,
  type Database,
  type DatabaseReference,
  type Unsubscribe,
} from "firebase/database";
import { createMemo, createSignal } from "solid-js";
import { createStore } from "solid-js/store";
import {
  AUTH_SESSION_KEY,
  DEFAULT_MASTER_PIN,
  DEFAULT_PANCHAYATS,
  DEFAULT_PUBLIC_PIN,
  DEFAULT_SAHAYAKS,
  DEFAULT_SAHAYAK_PIN,
  DEFAULT_SUPER_MASTER_PIN,
  DEFAULT_VILLAGE_JC_PREFIXES,
  FIREBASE_CONFIG_STORAGE_KEY,
  STORAGE_KEY,
  analyzeDuplicates,
  cleanRemarksText,
  extractRecordsFromAnyNode,
  get8PointIssuesForRecord,
  getActorName,
  getFilteredRecords,
  getLoggedInSahayak,
  getPanchayatCanonical,
  getPanchayatVbgramgUrl,
  getScopeRecords,
  hasActualJobCard,
  isMasterUser,
  isReadOnlyUser,
  isSuperMasterUser,
  learnVillageJobCardPrefixesFromRecords,
  mergeRecordsPreservingUpdates,
  normKey,
  normVillageKey,
  normalizeRecord,
  nowStamp,
  nowTimeFormatted,
  serializeRecordForFirebase,
  setActiveUndoHandler,
  showToast,
  todayFormatted,
  validateJobCardCode,
  type AuthSession,
  type AuthTab,
  type BeneficiaryRecord,
  type JobCardDirectoryEntry,
  type MainTab,
  type PanchayatInfo,
  type PortalFilters,
  type PortalPages,
  type SahayakConfig,
  type SharedBatch,
  type VerificationStatus,
  type VerifiedSubfilter,
} from "@shared/lib";
import {
  PORTAL_ROOT,
  RTDB_PATHS,
  normalizeFirebaseUrl,
  rtdb as defaultRtdb,
  sanitizeFirebaseKey,
} from "./firebase";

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
  supervisorSignature: string;
  bdoSignature: string;
  enableSupervisorSignature: boolean;
  enableBdoSignature: boolean;
  enableDigitalSignatures: boolean;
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
    supervisorSignature: "",
    bdoSignature: "",
    enableSupervisorSignature: true,
    enableBdoSignature: true,
    enableDigitalSignatures: true,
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

export const [portalState, setPortalState] = createStore<PortalState>(createInitialState());

export const [fbConnected, setFbConnected] = createSignal(false);
export const [fbStatusText, setFbStatusText] = createSignal("कनेक्ट हो रहा है...");
export const [fbRecordsLoading, setFbRecordsLoading] = createSignal(false);
export const [fbRecordsNode, setFbRecordsNode] = createSignal<"recordsMap" | "records">("recordsMap");
export const [fbRemoteRecordCount, setFbRemoteRecordCount] = createSignal(0);
export const [fbDatabaseUrl, setFbDatabaseUrl] = createSignal(
  normalizeFirebaseUrl(import.meta.env.VITE_FIREBASE_DATABASE_URL ?? "") ||
    "https://khizarsarai-pmayg-default-rtdb.firebaseio.com",
);
export const [prefillShareMobile, setPrefillShareMobile] = createSignal("");
export const [printHtml, setPrintHtml] = createSignal("");

let activeDb: Database = defaultRtdb;
let activeDbRef: DatabaseReference | null = null;
let fbUnsubs: Unsubscribe[] = [];
let fbMetaIsStringPanchayats = false;
let fbMetaTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;

export const scopeRecords = createMemo(() =>
  getScopeRecords(
    portalState.records,
    portalState.auth,
    portalState.sahayaks,
    portalState.masterPanchayats,
  ),
);

export const filteredRecords = createMemo(() =>
  getFilteredRecords(
    portalState.records,
    portalState.auth,
    portalState.sahayaks,
    portalState.filters,
    portalState.villageJobCardPrefixes,
    portalState.learnedVillagePrefixes,
    validateJobCardCode,
    portalState.masterPanchayats,
  ),
);

export function getFirebaseKeyForRecord(record: BeneficiaryRecord): string {
  return sanitizeFirebaseKey(record._fbKey || record.id || record.regNo);
}

const IDB_NAME = "khizarsarai_pmayg_idb";
const IDB_STORE = "snapshot";
const IDB_KEY = "records_cache_v1";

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
function scheduleSaveRecordsToIdb(): void {
  if (idbSaveTimer) clearTimeout(idbSaveTimer);
  idbSaveTimer = setTimeout(() => {
    idbSaveTimer = null;
    void (async () => {
      try {
        const db = await openRecordsIdb();
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(
          {
            records: portalState.records.map((r) => ({ ...r })),
            jcDirectory: portalState.jcDirectory.map((d) => ({ ...d })),
          },
          IDB_KEY,
        );
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      } catch {
        // IndexedDB optional cache; ignore in restricted contexts
      }
    })();
  }, 300);
}

async function loadRecordsCacheFromIdb(): Promise<void> {
  try {
    const db = await openRecordsIdb();
    const cached = await new Promise<{ records?: unknown[]; jcDirectory?: unknown[] } | null>(
      (resolve) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve((req.result as { records?: unknown[]; jcDirectory?: unknown[] }) ?? null);
        req.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
      },
    );
    if (!cached) return;
    if (portalState.jcDirectory.length === 0 && Array.isArray(cached.jcDirectory)) {
      setPortalState("jcDirectory", cached.jcDirectory as JobCardDirectoryEntry[]);
    }
    if (portalState.records.length === 0 && Array.isArray(cached.records) && cached.records.length > 0) {
      const normalized = cached.records
        .map((r, i) => normalizeRecord(r, i, portalState.masterPanchayats))
        .filter((r): r is BeneficiaryRecord => r !== null);
      if (portalState.records.length === 0 && normalized.length > 0) {
        setPortalState("records", normalized);
        refreshLearnedVillagePrefixes();
      }
    }
  } catch {
    // ignore IndexedDB cache miss
  }
}

export function saveStateToLocal(): void {
  try {
    const payload = {
      masterPin: portalState.masterPin || DEFAULT_MASTER_PIN,
      superMasterPin: portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN,
      publicPin: portalState.publicPin || DEFAULT_PUBLIC_PIN,
      showSahayakActionTabs: Boolean(portalState.showSahayakActionTabs),
      sahayaks: portalState.sahayaks,
      supervisorSignature: portalState.supervisorSignature || "",
      bdoSignature: portalState.bdoSignature || "",
      enableSupervisorSignature: portalState.enableSupervisorSignature !== false,
      enableBdoSignature: portalState.enableBdoSignature !== false,
      enableDigitalSignatures: Boolean(portalState.enableDigitalSignatures),
      masterPanchayats: portalState.masterPanchayats,
      villageJobCardPrefixes: portalState.villageJobCardPrefixes,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota failures cleanly
  }
  scheduleSaveRecordsToIdb();
}

export function loadStateFromLocal(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return;

    if (parsed.masterPin) setPortalState("masterPin", String(parsed.masterPin));
    if (parsed.superMasterPin) setPortalState("superMasterPin", String(parsed.superMasterPin));
    if (parsed.publicPin) setPortalState("publicPin", String(parsed.publicPin));
    if (typeof parsed.showSahayakActionTabs === "boolean") {
      setPortalState("showSahayakActionTabs", parsed.showSahayakActionTabs);
    }
    if (typeof parsed.supervisorSignature === "string") {
      setPortalState("supervisorSignature", parsed.supervisorSignature);
    }
    if (typeof parsed.bdoSignature === "string") {
      setPortalState("bdoSignature", parsed.bdoSignature);
    }
    if (typeof parsed.enableSupervisorSignature === "boolean") {
      setPortalState("enableSupervisorSignature", parsed.enableSupervisorSignature);
    }
    if (typeof parsed.enableBdoSignature === "boolean") {
      setPortalState("enableBdoSignature", parsed.enableBdoSignature);
    }
    if (typeof parsed.enableDigitalSignatures === "boolean") {
      setPortalState("enableDigitalSignatures", parsed.enableDigitalSignatures);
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
      const normalized = parsed.records
        .map((r, i) => normalizeRecord(r, i, portalState.masterPanchayats))
        .filter((r): r is BeneficiaryRecord => r !== null);
      setPortalState("records", normalized);
    }
  } catch (err) {
    console.warn("LocalStorage load failed:", err);
  }
  void loadRecordsCacheFromIdb();
}

export function refreshLearnedVillagePrefixes(): void {
  setPortalState(
    "learnedVillagePrefixes",
    learnVillageJobCardPrefixesFromRecords(portalState.records),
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
  saveAuthSession(null);
  setPortalState("filters", {
    sahayak: "ALL",
    panchayat: "ALL",
    village: "ALL",
    category: "ALL",
    jobCard: "ALL",
    search: "",
  });
}

export function getSavedFirebaseDatabaseUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fbParam = params.get("fb");
    if (fbParam) {
      const url = normalizeFirebaseUrl(decodeURIComponent(fbParam));
      if (url) {
        localStorage.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify({ databaseURL: url }));
        return url;
      }
    }
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(FIREBASE_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { databaseURL?: string };
      if (parsed?.databaseURL) {
        return normalizeFirebaseUrl(parsed.databaseURL);
      }
    }
  } catch {
    // ignore
  }
  return (
    normalizeFirebaseUrl(import.meta.env.VITE_FIREBASE_DATABASE_URL ?? "") ||
    "https://khizarsarai-pmayg-default-rtdb.firebaseio.com"
  );
}

function clearFbListeners(): void {
  for (const unsub of fbUnsubs) {
    try {
      unsub();
    } catch {
      // ignore
    }
  }
  fbUnsubs = [];
}

function childRef(subPath: string): DatabaseReference {
  return ref(activeDb, `${PORTAL_ROOT}/${subPath}`);
}

export function initFirebaseFromUrl(rawUrl: string): void {
  const url = normalizeFirebaseUrl(rawUrl);
  if (!url) {
    setFbConnected(false);
    setFbStatusText("Local Mode");
    return;
  }

  clearFbListeners();
  setFbDatabaseUrl(url);

  try {
    const defaultUrl =
      normalizeFirebaseUrl(import.meta.env.VITE_FIREBASE_DATABASE_URL ?? "") ||
      "https://khizarsarai-pmayg-default-rtdb.firebaseio.com";

    if (url === defaultUrl) {
      activeDb = defaultRtdb;
    } else {
      const customAppName = `khizarsarai_pmayg_${sanitizeFirebaseKey(url).slice(0, 32)}`;
      const existing = getApps().find((a) => a.name === customAppName);
      const customApp =
        existing ??
        initializeApp(
          {
            apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || "AIzaSyDummyKeyForPublicRTDB",
            databaseURL: url,
          },
          customAppName,
        );
      activeDb = getDatabase(customApp);
    }

    activeDbRef = ref(activeDb, PORTAL_ROOT);
    setFbConnected(true);
    setFbRecordsLoading(true);
    setFbStatusText(
      portalState.records.length > 0
        ? `Firebase Sync (${portalState.records.length})...`
        : "Firebase Live...",
    );

    const metaUnsub = onValue(childRef(RTDB_PATHS.meta), (snap) => {
      const meta = snap.val() as Record<string, unknown> | null;
      if (!meta || typeof meta !== "object") return;

      if (meta.masterPin) setPortalState("masterPin", String(meta.masterPin));
      if (meta.superMasterPin) setPortalState("superMasterPin", String(meta.superMasterPin));
      if (meta.publicPin) setPortalState("publicPin", String(meta.publicPin));
      if (typeof meta.showSahayakActionTabs === "boolean") {
        setPortalState("showSahayakActionTabs", meta.showSahayakActionTabs);
      }
      if (typeof meta.supervisorSignature === "string") {
        setPortalState("supervisorSignature", meta.supervisorSignature);
      }
      if (typeof meta.bdoSignature === "string") {
        setPortalState("bdoSignature", meta.bdoSignature);
      }
      if (typeof meta.enableSupervisorSignature === "boolean") {
        setPortalState("enableSupervisorSignature", meta.enableSupervisorSignature);
      }
      if (typeof meta.enableBdoSignature === "boolean") {
        setPortalState("enableBdoSignature", meta.enableBdoSignature);
      }
      if (typeof meta.enableDigitalSignatures === "boolean") {
        setPortalState("enableDigitalSignatures", meta.enableDigitalSignatures);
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
        for (const item of meta.masterPanchayats as Array<string | Partial<PanchayatInfo>>) {
          if (typeof item === "string") {
            const canon = getPanchayatCanonical(item, undefined, portalState.masterPanchayats);
            const base = mergedGps.get(canon) || { code: canon, hi: item, jcCode: "", url: "" };
            if (/[\u0900-\u097F]/.test(item) && !base.hi) base.hi = item;
            mergedGps.set(canon, base);
          } else if (item && typeof item === "object" && item.code) {
            const canon = getPanchayatCanonical(item.code, undefined, portalState.masterPanchayats);
            const def = mergedGps.get(canon) || { code: canon, hi: "", jcCode: "", url: "" };
            mergedGps.set(canon, { ...def, ...item, code: canon });
          }
        }
        setPortalState("masterPanchayats", Array.from(mergedGps.values()));
      }
      if (meta.panchayatJobCardCodes && typeof meta.panchayatJobCardCodes === "object") {
        const mapCodes = meta.panchayatJobCardCodes as Record<string, string>;
        const nextGps = portalState.masterPanchayats.map((p) => ({ ...p }));
        for (const k of Object.keys(mapCodes)) {
          const canon = getPanchayatCanonical(k, undefined, nextGps);
          const m = String(mapCodes[k] || "").match(/BH-07-004-(\d{3})/);
          const target = nextGps.find((p) => p.code === canon);
          if (target && m) target.jcCode = m[1];
        }
        setPortalState("masterPanchayats", nextGps);
      }
      if (meta.panchayatVbgramgUrls && typeof meta.panchayatVbgramgUrls === "object") {
        const mapUrls = meta.panchayatVbgramgUrls as Record<string, string>;
        const nextGps = portalState.masterPanchayats.map((p) => ({ ...p }));
        for (const k of Object.keys(mapUrls)) {
          const canon = getPanchayatCanonical(k, undefined, nextGps);
          const u = String(mapUrls[k] || "").trim();
          const target = nextGps.find((p) => p.code === canon);
          if (target && u) target.url = u;
        }
        setPortalState("masterPanchayats", nextGps);
      }
      const mergedVillagePrefs: Record<string, string> = { ...DEFAULT_VILLAGE_JC_PREFIXES };
      if (meta.villageJobCardCodes && typeof meta.villageJobCardCodes === "object") {
        const vMap = meta.villageJobCardCodes as Record<string, string>;
        for (const k of Object.keys(vMap)) {
          if (k.includes("::")) {
            const [gpPart, vilPart] = k.split("::");
            mergedVillagePrefs[
              normVillageKey(getPanchayatCanonical(gpPart, undefined, portalState.masterPanchayats), vilPart)
            ] = String(vMap[k]).toUpperCase();
          }
        }
      }
      if (meta.villageJobCardPrefixes && typeof meta.villageJobCardPrefixes === "object") {
        Object.assign(mergedVillagePrefs, meta.villageJobCardPrefixes as Record<string, string>);
      }
      setPortalState("villageJobCardPrefixes", mergedVillagePrefs);
      saveStateToLocal();
    });
    fbUnsubs.push(metaUnsub);

    const applyIncomingRecords = (parsed: BeneficiaryRecord[]) => {
      setFbRemoteRecordCount(parsed.length);
      if (parsed.length > 0) {
        if (
          parsed.length >= portalState.records.length ||
          portalState.records.length === 0 ||
          parsed.length >= 100
        ) {
          setPortalState("records", parsed);
        } else {
          setPortalState(
            "records",
            mergeRecordsPreservingUpdates(portalState.records, parsed),
          );
        }
        refreshLearnedVillagePrefixes();
        saveStateToLocal();
      }
      setFbRecordsLoading(false);
      setFbConnected(true);
      setFbStatusText(`Firebase Live (${portalState.records.length})`);
    };

    const attachRecordsListener = (nodeName: "recordsMap" | "records") => {
      setFbRecordsNode(nodeName);
      const recUnsub = onValue(
        childRef(nodeName),
        (snap) => {
          const parsed = extractRecordsFromAnyNode(snap.val(), portalState.masterPanchayats);
          applyIncomingRecords(parsed);
        },
        (err) => {
          console.warn("Firebase records read error:", err);
          setFbRecordsLoading(false);
          setFbConnected(false);
          setFbStatusText("Firebase त्रुटि");
        },
      );
      fbUnsubs.push(recUnsub);
    };

    void Promise.all([
      get(childRef(RTDB_PATHS.recordsMap)).catch(() => null),
      get(childRef(RTDB_PATHS.records)).catch(() => null),
    ])
      .then(([mapSnap, recSnap]) => {
        const mapList = mapSnap ? extractRecordsFromAnyNode(mapSnap.val(), portalState.masterPanchayats) : [];
        const recList = recSnap ? extractRecordsFromAnyNode(recSnap.val(), portalState.masterPanchayats) : [];
        if (mapList.length > 0 && mapList.length >= recList.length) {
          applyIncomingRecords(mapList);
          attachRecordsListener("recordsMap");
        } else if (recList.length > 0) {
          applyIncomingRecords(recList);
          attachRecordsListener("records");
        } else {
          setFbRecordsLoading(false);
          attachRecordsListener("recordsMap");
        }
      })
      .catch(() => {
        setFbRecordsLoading(false);
        attachRecordsListener("recordsMap");
      });

    const absorbDirectory = (val: unknown) => {
      if (!val || typeof val !== "object") return;
      const collected: JobCardDirectoryEntry[] = [];
      const pushEntry = (x: Record<string, unknown>, fallbackGp = "") => {
        const jc = String(x.jobCard || x.jc || "").trim().toUpperCase();
        if (!hasActualJobCard(jc)) return;
        collected.push({
          jobCard: jc,
          name: String(x.name || "").trim(),
          father: String(x.father || "").trim(),
          panchayat: getPanchayatCanonical(x.panchayat || x.gp || fallbackGp, jc, portalState.masterPanchayats),
          village: String(x.village || x.vil || "").trim(),
        });
      };

      if (Array.isArray(val)) {
        for (const x of val) {
          if (x && typeof x === "object") pushEntry(x as Record<string, unknown>);
        }
      } else {
        const mapVal = val as Record<string, unknown>;
        for (const bucketKey of Object.keys(mapVal)) {
          const entry = mapVal[bucketKey];
          if (Array.isArray(entry)) {
            for (const x of entry) {
              if (x && typeof x === "object") pushEntry(x as Record<string, unknown>, bucketKey);
            }
          } else if (entry && typeof entry === "object") {
            pushEntry(entry as Record<string, unknown>);
          }
        }
      }

      if (collected.length > 0) {
        const dedup = new Map<string, JobCardDirectoryEntry>();
        for (const d of portalState.jcDirectory) dedup.set(d.jobCard, d);
        for (const d of collected) dedup.set(d.jobCard, d);
        setPortalState("jcDirectory", Array.from(dedup.values()));
        saveStateToLocal();
      }
    };

    fbUnsubs.push(onValue(childRef(RTDB_PATHS.jobCardDirectory), (snap) => absorbDirectory(snap.val())));
    fbUnsubs.push(onValue(childRef(RTDB_PATHS.jcDirectory), (snap) => absorbDirectory(snap.val())));

    const batchUnsub = onValue(childRef(RTDB_PATHS.sharedBatches), (snap) => {
      const val = snap.val() as Record<string, SharedBatch> | null;
      if (!val || typeof val !== "object") return;
      setPortalState("sharedBatches", val);
      if (portalState.auth?.role === "shared_mobile" && portalState.auth.mobile) {
        const batch = val[portalState.auth.mobile];
        if (batch && Array.isArray(batch.ids)) {
          saveAuthSession({ ...portalState.auth, allowedIds: batch.ids });
        }
      }
    });
    fbUnsubs.push(batchUnsub);
  } catch (err) {
    console.error("Firebase init failed:", err);
    setFbRecordsLoading(false);
    setFbConnected(false);
    setFbStatusText("Local Mode");
  }
}

export function scheduleFirebaseMetaPush(): void {
  if (!activeDbRef) return;
  if (fbMetaTimer) clearTimeout(fbMetaTimer);
  fbMetaTimer = setTimeout(() => {
    const metaPatch: Record<string, unknown> = {
      masterPin: portalState.masterPin || DEFAULT_MASTER_PIN,
      superMasterPin: portalState.superMasterPin || DEFAULT_SUPER_MASTER_PIN,
      publicPin: portalState.publicPin || DEFAULT_PUBLIC_PIN,
      showSahayakActionTabs: Boolean(portalState.showSahayakActionTabs),
      sahayaks: portalState.sahayaks,
      supervisorSignature: portalState.supervisorSignature || "",
      bdoSignature: portalState.bdoSignature || "",
      enableSupervisorSignature: portalState.enableSupervisorSignature !== false,
      enableBdoSignature: portalState.enableBdoSignature !== false,
      enableDigitalSignatures: Boolean(portalState.enableDigitalSignatures),
      villageJobCardPrefixes: portalState.villageJobCardPrefixes,
      updatedAt: Date.now(),
    };
    if (!fbMetaIsStringPanchayats) {
      metaPatch.masterPanchayats = portalState.masterPanchayats;
    }
    update(childRef(RTDB_PATHS.meta), metaPatch).catch((err) =>
      console.warn("Meta push failed:", err),
    );
  }, 250);
}

export function pushSingleRecordToFirebase(record: BeneficiaryRecord): void {
  if (!activeDbRef || !record) return;
  const key = getFirebaseKeyForRecord(record);
  if (!key) return;
  const payload = serializeRecordForFirebase(
    record,
    fbRecordsNode(),
    portalState.sahayaks,
    portalState.masterPanchayats,
  );
  set(childRef(`${fbRecordsNode()}/${key}`), payload).catch((err) =>
    console.warn("Single record push failed:", err),
  );
}

export async function pushRecordsBatchToFirebase(recordsList: BeneficiaryRecord[]): Promise<void> {
  if (!activeDbRef || recordsList.length === 0) return;
  const updates: Record<string, unknown> = {};
  const node = fbRecordsNode();
  for (const r of recordsList) {
    const key = getFirebaseKeyForRecord(r);
    if (key) {
      updates[key] = serializeRecordForFirebase(
        r,
        node,
        portalState.sahayaks,
        portalState.masterPanchayats,
      );
    }
  }
  if (Object.keys(updates).length > 0) {
    await update(childRef(node), updates).catch((err) =>
      console.warn("Batch push warning:", err),
    );
  }
}

export async function pushAllRecordsToFirebase(): Promise<void> {
  if (!activeDbRef) {
    showToast("Firebase कनेक्ट नहीं है", "warn");
    return;
  }
  const total = portalState.records.length;
  if (total === 0) {
    showToast("सिंक करने के लिए कोई रिकॉर्ड नहीं है", "warn");
    return;
  }

  setPortalState("syncOverlay", {
    open: true,
    title: "Firebase Live सिंक जारी है...",
    sub: "कृपया पेज बंद न करें",
    percent: 0,
  });

  try {
    scheduleFirebaseMetaPush();
    const node = fbRecordsNode();
    const CHUNK_SIZE = 350;
    for (let start = 0; start < total; start += CHUNK_SIZE) {
      const chunk = portalState.records.slice(start, start + CHUNK_SIZE);
      const updates: Record<string, unknown> = {};
      for (const rec of chunk) {
        const key = getFirebaseKeyForRecord(rec);
        if (key) {
          updates[key] = serializeRecordForFirebase(
            rec,
            node,
            portalState.sahayaks,
            portalState.masterPanchayats,
          );
        }
      }
      await update(childRef(node), updates);
      const done = Math.min(total, start + CHUNK_SIZE);
      const percent = Math.round((done / total) * 100);
      setPortalState("syncOverlay", {
        open: true,
        title: "Firebase Live सिंक जारी है...",
        sub: `${done} / ${total} लाभुक सुरक्षित रूप से सिंक हो रहे हैं...`,
        percent,
      });
    }
    showToast(`☁️ सभी ${total} रिकॉर्ड सफलतापूर्वक Firebase Live पर मर्ज हो गए!`);
  } catch (err) {
    console.error("Bulk Firebase sync error:", err);
    showToast("Firebase सिंक में त्रुटि आई — कृपया इंटरनेट चेक करें", "error");
  } finally {
    setPortalState("syncOverlay", { open: false, title: "", sub: "", percent: 0 });
  }
}

export async function reloadFromFirebase(): Promise<void> {
  if (!activeDbRef) {
    showToast("Firebase कनेक्ट नहीं है", "warn");
    return;
  }
  try {
    const snap = await get(childRef(fbRecordsNode()));
    const parsed = extractRecordsFromAnyNode(snap.val(), portalState.masterPanchayats);
    setFbRemoteRecordCount(parsed.length);
    if (parsed.length > 0) {
      setPortalState("records", parsed);
      refreshLearnedVillagePrefixes();
      saveStateToLocal();
      showToast(`🔄 Firebase (${fbRecordsNode()}) से ${parsed.length} रिकॉर्ड रीलोड हो गए`);
    } else {
      showToast("Firebase सर्वर पर कोई रिकॉर्ड नहीं मिला", "warn");
    }
  } catch (err) {
    console.error("Reload failed:", err);
    showToast("रीलोड करने में त्रुटि आई", "error");
  }
}

function mutateRecordById(
  recId: string,
  mutator: (draft: BeneficiaryRecord) => BeneficiaryRecord,
  withUndo = true,
): BeneficiaryRecord | null {
  const idx = portalState.records.findIndex((r) => r.id === recId);
  if (idx < 0) return null;
  const previous = { ...portalState.records[idx] };
  const updated = mutator({ ...previous });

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
  setPortalState("sanctionModal", { open: false, recId: "", markEligible: false, draftRemarks: "" });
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
  const updated = mutateRecordById(recId, (rec) => {
    const cleanedRem = cleanRemarksText(draftRemarks) || rec.remarks;
    rec.status = newStatus;
    rec.editCount = (Number(rec.editCount) || 0) + 1;
    if (newStatus === "pending") {
      rec.verifiedDate = "";
      rec.rejectionReason = "";
      rec.rejectionExported = false;
      rec.sentToDrda = false;
      rec.drdaSentDate = "";
      rec.drdaSentBy = "";
    } else {
      rec.remarks = cleanedRem;
      if (newStatus === "ineligible") {
        rec.rejectionReason = cleanedRem;
        rec.rejectionExported = false;
        rec.sentToDrda = false;
      }
      rec.verifiedDate = todayFormatted();
      rec.updatedBy = actor;
      rec.updatedTime = nowTimeFormatted();
    }
    return rec;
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
  return mutateRecordById(input.recId, (rec) => {
    rec.priorityOrder = input.priorityOrder.trim();
    rec.aadhaarNo = formattedAadhaar;
    if (input.mobile !== undefined) {
      rec.mobile = mobDigits.length === 10 ? mobDigits : "";
    }
    rec.khataKhesra = input.khataKhesra.trim();
    rec.chauhaddiNorth = input.chauhaddiNorth.trim();
    rec.chauhaddiSouth = input.chauhaddiSouth.trim();
    rec.chauhaddiEast = input.chauhaddiEast.trim();
    rec.chauhaddiWest = input.chauhaddiWest.trim();
    if (input.markEligible) {
      rec.remarks = input.remarks.trim() || rec.remarks || "योग्य";
      rec.status = "eligible";
      rec.verifiedDate = todayFormatted();
      rec.sanctionExported = false;
    } else {
      rec.remarks = input.remarks.trim();
    }
    rec.editCount = (Number(rec.editCount) || 0) + 1;
    rec.updatedBy = actor;
    rec.updatedTime = nowTimeFormatted();
    return rec;
  });
}

export async function sendRecordsToDrda(recordsToSend: BeneficiaryRecord[]): Promise<void> {
  if (isReadOnlyUser(portalState.auth)) return;
  const targetIds = new Set(
    recordsToSend.filter((r) => r.status === "eligible" && !r.sentToDrda).map((r) => r.id),
  );
  if (targetIds.size === 0) {
    showToast("कृपया पहले कम से कम एक योग्य (Eligible) लाभुक चुनें", "warn");
    return;
  }

  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const next: BeneficiaryRecord = {
        ...r,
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
  const updated = mutateRecordById(recId, (rec) => ({
    ...rec,
    sentToDrda: false,
    drdaSentDate: "",
    drdaSentBy: "",
    updatedBy: actor,
    updatedTime: nowTimeFormatted(),
  }));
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
  const targets = filteredRecords().filter((r) => Boolean(r.sentToDrda) && selectedSet.has(r.id));
  if (targets.length === 0) {
    showToast("कृपया पहले DRDA सूची में लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const next: BeneficiaryRecord = {
        ...r,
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
  const updated = mutateRecordById(recId, (rec) => {
    const issues = get8PointIssuesForRecord(rec);
    const autoReason =
      issues.length > 0 ? issues.join(", ") : rec.eligSanctionNote || "8-पॉइंट इश्यू / दस्तावेज़ लंबित";
    return {
      ...rec,
      holdFromDrda: true,
      holdReason: autoReason,
      holdDate: todayFormatted(),
      updatedBy: actor,
      updatedTime: nowTimeFormatted(),
    };
  });
  if (updated) {
    showToast(`⏸ ${updated.name || updated.regNo} को Hold सूची में रखा गया`, "warn", true);
  }
}

export function releaseRecordFromHold(recId: string): void {
  if (isReadOnlyUser(portalState.auth)) return;
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const updated = mutateRecordById(recId, (rec) => ({
    ...rec,
    holdFromDrda: false,
    holdReason: "",
    holdDate: "",
    updatedBy: actor,
    updatedTime: nowTimeFormatted(),
  }));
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
    (r) => r.status === "eligible" && !r.sentToDrda && !r.holdFromDrda && sel.has(r.id),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले सत्यापित सूची में योग्य लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const dateStr = todayFormatted();
  const timeStr = nowTimeFormatted();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const issues = get8PointIssuesForRecord(r);
      const next: BeneficiaryRecord = {
        ...r,
        holdFromDrda: true,
        holdReason: issues.length > 0 ? issues.join(", ") : r.eligSanctionNote || "8-पॉइंट इश्यू / दस्तावेज़ लंबित",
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
    (r) => Boolean(r.holdFromDrda) && !r.sentToDrda && sel.has(r.id),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले Hold सूची में लाभुकों को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const next: BeneficiaryRecord = {
        ...r,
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
    (r) => r.status !== "pending" && !r.sentToDrda && (selS.has(r.id) || selR.has(r.id)),
  );
  if (targets.length === 0) {
    showToast("कृपया पहले कम से कम एक लाभुक को टिक (☑) करें", "warn");
    return;
  }
  const targetIds = new Set(targets.map((r) => r.id));
  const actor = getActorName(portalState.auth, portalState.sahayaks);
  const timeStr = nowTimeFormatted();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetIds.has(r.id),
    (r) => {
      const next: BeneficiaryRecord = {
        ...r,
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
  const updated = mutateRecordById(recId, (rec) => ({
    ...rec,
    jobCard: val,
    updatedBy: actor,
    updatedTime: nowTimeFormatted(),
  }));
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
  const updated = mutateRecordById(recId, (rec) => ({
    ...rec,
    jobCard: "",
    updatedBy: actor,
    updatedTime: nowTimeFormatted(),
  }));
  if (updated) {
    refreshLearnedVillagePrefixes();
    saveStateToLocal();
    showToast("जॉब कार्ड हटाया गया", "info", true);
  }
}

export async function bulkSaveJobCardMap(entries: Array<{ recId: string; value: string }>): Promise<void> {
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
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => validMap.has(r.id),
    (r) => {
      const next: BeneficiaryRecord = {
        ...r,
        jobCard: validMap.get(r.id)!,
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
  const stamp = nowStamp();
  const changed: BeneficiaryRecord[] = [];

  setPortalState(
    "records",
    (r) => targetSet.has(r.id),
    (r) => {
      const logs = [...(r.activityLog ?? [])];
      logs.push({
        by: actor,
        at: stamp,
        action: flag ? "जिला स्वीकृत मार्क" : "जिला स्वीकृति हटाई गई",
      });
      const next: BeneficiaryRecord = {
        ...r,
        districtSanctioned: flag,
        sentToDrda: flag ? true : r.sentToDrda,
        holdFromDrda: flag ? false : r.holdFromDrda,
        status: flag && r.status === "pending" ? "eligible" : r.status,
        activityLog: logs,
      };
      changed.push(next);
      return next;
    },
  );
  saveStateToLocal();
  void pushRecordsBatchToFirebase(changed);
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
    const keepKeys = new Set<string>();
    const node = fbRecordsNode();
    const cleanedKeep = keepList.map((r) => {
      const key = getFirebaseKeyForRecord(r);
      if (key) keepKeys.add(key);
      return { ...r, _fbKey: key };
    });

    setPortalState("records", cleanedKeep);
    refreshLearnedVillagePrefixes();
    saveStateToLocal();

    if (activeDbRef) {
      const updates: Record<string, unknown> = {};
      for (const rem of removeList) {
        const key = sanitizeFirebaseKey(rem.record._fbKey || rem.record.id || rem.record.regNo);
        if (key && !keepKeys.has(key)) {
          updates[key] = null;
        }
      }
      for (const rec of cleanedKeep) {
        const key = rec._fbKey;
        if (key) {
          updates[key] = serializeRecordForFirebase(
            rec,
            node,
            portalState.sahayaks,
            portalState.masterPanchayats,
          );
        }
      }
      const allKeys = Object.keys(updates);
      const CHUNK = 350;
      for (let i = 0; i < allKeys.length; i += CHUNK) {
        const sliceObj: Record<string, unknown> = {};
        for (const k of allKeys.slice(i, i + CHUNK)) {
          sliceObj[k] = updates[k];
        }
        await update(childRef(node), sliceObj);
        const pct = Math.min(100, Math.round(((i + CHUNK) / allKeys.length) * 100));
        setPortalState("syncOverlay", "percent", pct);
      }
    }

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
  const batch: SharedBatch = {
    mobile,
    label,
    ids,
    updatedAt: Date.now(),
    updatedBy: getActorName(portalState.auth, portalState.sahayaks),
  };
  setPortalState("sharedBatches", mobile, batch);
  if (activeDbRef) {
    await set(childRef(`${RTDB_PATHS.sharedBatches}/${mobile}`), batch);
  }
}

export async function pushJcDirectoryToFirebase(entries: JobCardDirectoryEntry[]): Promise<void> {
  const merged = new Map<string, JobCardDirectoryEntry>();
  for (const d of portalState.jcDirectory) merged.set(d.jobCard, d);
  for (const d of entries) merged.set(d.jobCard, d);
  const nextDir = Array.from(merged.values());
  setPortalState("jcDirectory", nextDir);
  saveStateToLocal();

  if (activeDbRef && nextDir.length > 0) {
    const byGp: Record<string, JobCardDirectoryEntry[]> = {};
    for (const d of nextDir) {
      const gp = d.panchayat || "OTHER";
      if (!byGp[gp]) byGp[gp] = [];
      byGp[gp].push(d);
    }
    await set(childRef(RTDB_PATHS.jobCardDirectory), byGp).catch((err) =>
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
  setPortalState(key, (prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
  );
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

  loadStateFromLocal();
  refreshLearnedVillagePrefixes();

  const urlParams = new URLSearchParams(window.location.search);
  const sharedMobParam = String(urlParams.get("shareMobile") || "").replace(/\D/g, "");
  if (sharedMobParam.length === 10) {
    setPortalState("authTab", "public");
    setPrefillShareMobile(sharedMobParam);
  }

  const savedSession = loadAuthSession();
  if (savedSession) {
    saveAuthSession(savedSession);
  }

  const fbUrl = getSavedFirebaseDatabaseUrl();
  initFirebaseFromUrl(fbUrl);
}

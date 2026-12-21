import type { BeneficiaryRecord, JobCardDirectoryEntry, SharedBatch } from "@shared/lib";

/**
 * Single source of truth for the Cloudflare Worker D1 API URL.
 * Change this constant (or set VITE_API_BASE_URL) to switch environments.
 */
export const API_BASE_URL = "https://pmayg-api.baiju-verma.workers.dev";

export const API_CONFIG_STORAGE_KEY = "ia_survey_api_config_v1";
export const PORTAL_ROOT = "khizarsarai-pmayg-d1";
export const D1_UPLOAD_CHUNK_SIZE = 50;

export type BulkUpsertMode = "merge" | "replace";

const REQUEST_TIMEOUT_MS = 12000;
const BULK_TIMEOUT_MS = 25000;

export function normalizeApiBaseUrl(rawUrl: string): string {
  let normalized = rawUrl
    .trim()
    .replace(/^http:\/\//i, (match) =>
      /^http:\/\/(localhost|127\.0\.0\.1)/i.test(rawUrl.trim()) ? match : "https://",
    )
    .replace(/\/+$/, "");
  if (normalized && !/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  return normalized;
}

export function resolveDefaultApiBaseUrl(): string {
  const fromEnv = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL ?? "");
  return fromEnv || API_BASE_URL;
}

/** Keeps compatibility with existing helper callers that sanitize record IDs. */
export function sanitizeRecordId(rawKey: string): string {
  return String(rawKey || "")
    .trim()
    .replace(/[.#$[\]/]/g, "_")
    .slice(0, 120);
}

/** Alias kept for backward compatibility with existing imports. */
export const normalizeFirebaseUrl = normalizeApiBaseUrl;
export const sanitizeFirebaseKey = sanitizeRecordId;

function buildUrl(baseUrl: string, path: string, params?: Record<string, string>): string {
  const cleanBase = normalizeApiBaseUrl(baseUrl) || API_BASE_URL;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${cleanBase}${cleanPath}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== "") url.searchParams.set(k, v);
    }
  }
  return url.toString();
}

async function apiFetchJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const res = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
      signal: controller?.signal,
    });
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Invalid JSON from API (${res.status})`);
      }
    }
    if (!res.ok) {
      const errMsg =
        parsed && typeof parsed === "object" && "error" in parsed
          ? String((parsed as { error?: unknown }).error || `HTTP ${res.status}`)
          : `HTTP ${res.status}`;
      throw new Error(errMsg);
    }
    return parsed as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface HealthResponse {
  ok: boolean;
  service?: string;
  database?: string;
  total?: number;
}

export async function fetchApiHealth(baseUrl: string): Promise<HealthResponse> {
  return apiFetchJson<HealthResponse>(buildUrl(baseUrl, "/api/health"));
}

interface BeneficiariesPageResponse {
  ok: boolean;
  records?: BeneficiaryRecord[];
  count?: number;
  has_more?: boolean;
  next_cursor?: string | null;
}

export interface FetchBeneficiariesOptions {
  panchayats?: string[];
  status?: string;
  onPage?: (loadedSoFar: number) => void;
}

/**
 * Fetches all matching beneficiaries from Cloudflare D1 using keyset pagination
 * (zero OFFSET, explicit LIMIT <= 100 per Worker request).
 */
export async function fetchAllBeneficiariesFromApi(
  baseUrl: string,
  options: FetchBeneficiariesOptions = {},
): Promise<BeneficiaryRecord[]> {
  const all: BeneficiaryRecord[] = [];
  let cursor = "";
  const gpList = (options.panchayats || [])
    .map((p) => p.trim().toUpperCase())
    .filter((p) => p && p !== "ALL");
  const gpParam = gpList.length > 0 ? gpList.join(",") : "";
  const statusParam = options.status && options.status !== "ALL" ? options.status : "";

  for (let page = 0; page < 500; page++) {
    const params: Record<string, string> = { limit: "100" };
    if (gpParam) params.panchayat = gpParam;
    if (statusParam) params.status = statusParam;
    if (cursor) params.after_id = cursor;

    const res = await apiFetchJson<BeneficiariesPageResponse>(
      buildUrl(baseUrl, "/api/beneficiaries", params),
    );
    const batch = Array.isArray(res.records) ? res.records : [];
    for (const r of batch) all.push(r);
    options.onPage?.(all.length);

    if (!res.has_more || !res.next_cursor || res.next_cursor === cursor) {
      break;
    }
    cursor = res.next_cursor;
  }

  return all;
}

export interface BulkUpsertResponse {
  ok: boolean;
  upserted: number;
  skipped: number;
}

export async function bulkUpsertBeneficiariesToApi(
  baseUrl: string,
  records: BeneficiaryRecord[],
  onProgress?: (done: number, total: number) => void,
  options: { mode?: BulkUpsertMode } = {},
): Promise<BulkUpsertResponse> {
  const mode: BulkUpsertMode = options.mode ?? "merge";
  const total = records.length;
  let totalUpserted = 0;
  let totalSkipped = 0;

  for (let start = 0; start < total; start += D1_UPLOAD_CHUNK_SIZE) {
    const chunk = records.slice(start, start + D1_UPLOAD_CHUNK_SIZE);
    const res = await apiFetchJson<BulkUpsertResponse>(
      buildUrl(baseUrl, "/api/beneficiaries/bulk"),
      {
        method: "POST",
        body: JSON.stringify({ records: chunk, mode }),
      },
      BULK_TIMEOUT_MS,
    );
    totalUpserted += Number(res.upserted || 0);
    totalSkipped += Number(res.skipped || 0);
    onProgress?.(Math.min(total, start + D1_UPLOAD_CHUNK_SIZE), total);
  }

  return { ok: true, upserted: totalUpserted, skipped: totalSkipped };
}

export async function patchBeneficiaryInApi(
  baseUrl: string,
  id: string,
  patch: Partial<BeneficiaryRecord>,
): Promise<BeneficiaryRecord | null> {
  const res = await apiFetchJson<{ ok: boolean; record?: BeneficiaryRecord | null }>(
    buildUrl(baseUrl, `/api/beneficiaries/${encodeURIComponent(id)}`),
    {
      method: "PATCH",
      body: JSON.stringify(patch),
    },
  );
  return res.record ?? null;
}

export async function deleteBeneficiaryFromApi(
  baseUrl: string,
  id: string,
): Promise<{ ok: boolean; deleted: number }> {
  return apiFetchJson<{ ok: boolean; deleted: number }>(
    buildUrl(baseUrl, `/api/beneficiaries/${encodeURIComponent(id)}`),
    { method: "DELETE" },
  );
}

export async function bulkDeleteBeneficiariesFromApi(
  baseUrl: string,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  let totalDeleted = 0;
  for (let start = 0; start < ids.length; start += D1_UPLOAD_CHUNK_SIZE) {
    const chunk = ids.slice(start, start + D1_UPLOAD_CHUNK_SIZE);
    const res = await apiFetchJson<{ ok: boolean; deleted?: number }>(
      buildUrl(baseUrl, "/api/beneficiaries/bulk-delete"),
      {
        method: "POST",
        body: JSON.stringify({ ids: chunk }),
      },
      BULK_TIMEOUT_MS,
    );
    totalDeleted += Number(res.deleted || 0);
  }
  return totalDeleted;
}

export async function fetchMetaFromApi(baseUrl: string): Promise<Record<string, unknown> | null> {
  const res = await apiFetchJson<{ ok: boolean; meta?: Record<string, unknown> | null }>(
    buildUrl(baseUrl, "/api/meta"),
  );
  return res.meta ?? null;
}

export async function patchMetaInApi(
  baseUrl: string,
  metaPatch: Record<string, unknown>,
): Promise<void> {
  await apiFetchJson(buildUrl(baseUrl, "/api/meta"), {
    method: "PATCH",
    body: JSON.stringify(metaPatch),
  });
}

export async function fetchJcDirectoryFromApi(baseUrl: string): Promise<JobCardDirectoryEntry[]> {
  const all: JobCardDirectoryEntry[] = [];
  let cursor = "";

  for (let page = 0; page < 200; page++) {
    const params: Record<string, string> = { limit: "100" };
    if (cursor) params.after_jc = cursor;
    const res = await apiFetchJson<{
      ok: boolean;
      entries?: JobCardDirectoryEntry[];
      has_more?: boolean;
      next_cursor?: string | null;
    }>(buildUrl(baseUrl, "/api/jc-directory", params));
    const batch = Array.isArray(res.entries) ? res.entries : [];
    for (const e of batch) all.push(e);
    if (!res.has_more || !res.next_cursor || res.next_cursor === cursor) {
      break;
    }
    cursor = res.next_cursor;
  }

  return all;
}

export async function bulkUpsertJcDirectoryToApi(
  baseUrl: string,
  entries: JobCardDirectoryEntry[],
): Promise<void> {
  for (let start = 0; start < entries.length; start += D1_UPLOAD_CHUNK_SIZE) {
    const chunk = entries.slice(start, start + D1_UPLOAD_CHUNK_SIZE);
    await apiFetchJson(
      buildUrl(baseUrl, "/api/jc-directory/bulk"),
      {
        method: "POST",
        body: JSON.stringify({ entries: chunk }),
      },
      BULK_TIMEOUT_MS,
    );
  }
}

export async function fetchSharedBatchesFromApi(
  baseUrl: string,
): Promise<Record<string, SharedBatch>> {
  const res = await apiFetchJson<{ ok: boolean; batches?: Record<string, SharedBatch> }>(
    buildUrl(baseUrl, "/api/shared-batches"),
  );
  return res.batches && typeof res.batches === "object" ? res.batches : {};
}

export async function putSharedBatchToApi(
  baseUrl: string,
  mobile: string,
  batchPayload: SharedBatch,
): Promise<void> {
  await apiFetchJson(buildUrl(baseUrl, `/api/shared-batches/${encodeURIComponent(mobile)}`), {
    method: "PUT",
    body: JSON.stringify(batchPayload),
  });
}

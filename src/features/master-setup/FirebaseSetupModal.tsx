import { Show, createEffect, createSignal, createUniqueId, type JSX } from "solid-js";
import { CloudUpload, Database, Eraser, RefreshCw, Share2, X } from "lucide-solid";
import {
  API_BASE_URL,
  API_CONFIG_STORAGE_KEY,
  fbConnected,
  fbDatabaseUrl,
  fbRemoteRecordCount,
  initFirebaseFromUrl,
  normalizeApiBaseUrl,
  portalState,
  pushAllRecordsToFirebase,
  reloadFromFirebase,
  setPortalState,
} from "@shared/db";
import { copyTextSafe, isSuperMasterUser, showToast } from "@shared/lib";

function parseApiUrlInput(rawText: string): string | null {
  const txt = rawText.trim();
  if (!txt) return null;
  if (/^https?:\/\//i.test(txt) || (!txt.includes("{") && txt.includes("."))) {
    return normalizeApiBaseUrl(txt) || null;
  }
  try {
    const parsed = JSON.parse(txt) as { apiBaseUrl?: string; url?: string };
    const candidate = parsed?.apiBaseUrl || parsed?.url;
    if (candidate) return normalizeApiBaseUrl(candidate) || null;
  } catch {
    return null;
  }
  return null;
}

export function FirebaseSetupModal(): JSX.Element {
  const inputId = createUniqueId();
  const [urlText, setUrlText] = createSignal("");

  createEffect(() => {
    if (portalState.firebaseModalOpen) {
      setUrlText(fbDatabaseUrl() || API_BASE_URL);
    }
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const url = parseApiUrlInput(urlText());
    if (!url) {
      showToast("कृपया सही Cloudflare Worker API URL दर्ज करें", "warn");
      return;
    }
    try {
      localStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify({ apiBaseUrl: url }));
    } catch {
      // ignore
    }
    setPortalState("firebaseModalOpen", false);
    initFirebaseFromUrl(url);
    showToast("Cloudflare D1 Worker API से कनेक्ट हो गया!");
  };

  const copyShareLink = () => {
    const urlObj = new URL(window.location.href);
    urlObj.searchParams.delete("shareMobile");
    urlObj.searchParams.delete("fb");
    urlObj.searchParams.set("api", fbDatabaseUrl());
    copyTextSafe(urlObj.toString());
    showToast("लाइव ऑटो-कनेक्ट लिंक कॉपी हो गया!");
  };

  return (
    <Show when={portalState.firebaseModalOpen && isSuperMasterUser(portalState.auth)}>
      <div class="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-900/75 p-4 backdrop-blur-sm">
        <div class="w-full max-w-lg overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-6 py-4">
            <div>
              <h3 class="flex items-center gap-1.5 text-base font-extrabold text-stone-900">
                <Database size={16} class="shrink-0 text-amber-600" aria-hidden="true" />
                <span>Cloudflare D1 Worker API सेटअप</span>
              </h3>
              <p class="text-xs text-stone-500">
                केवल मास्टर एडमिन के लिए — सभी डिवाइस पर ताज़ा SQL डेटा
              </p>
            </div>
            <button
              type="button"
              aria-label="बंद करें"
              onClick={() => setPortalState("firebaseModalOpen", false)}
              class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-stone-200 text-sm font-bold text-stone-700 hover:bg-stone-300"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} class="space-y-4 p-6">
            <div class="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs leading-relaxed text-stone-700">
              <div class="flex items-center gap-1.5">
                <strong>स्टेटस:</strong>
                <span class="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    aria-hidden="true"
                    class={`h-2 w-2 rounded-full ${fbConnected() ? "bg-emerald-600" : "bg-amber-500"}`}
                  />
                  <span>{fbConnected() ? "Cloudflare D1 Live कनेक्टेड" : "ऑफ़लाइन / Local Cache"}</span>
                </span>
              </div>
              <div class="mt-0.5 break-all">
                <strong>Worker API URL:</strong> {fbDatabaseUrl()}
              </div>
              <div class="tabular-metrics mt-0.5">
                <strong>डेटाबेस:</strong> khizarsarai-pmayg-db • <strong>सर्वर रिकॉर्ड:</strong>{" "}
                {fbRemoteRecordCount()} • <strong>लोकल रिकॉर्ड:</strong> {portalState.records.length}
              </div>
            </div>

            <div>
              <label for={inputId} class="mb-1.5 block text-xs font-extrabold text-stone-800">
                Cloudflare Worker Base URL
              </label>
              <input
                id={inputId}
                type="url"
                value={urlText()}
                onInput={(e) => setUrlText(e.currentTarget.value)}
                placeholder={API_BASE_URL}
                class="min-h-10 w-full rounded-2xl border border-stone-300 bg-white px-3.5 font-mono text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void pushAllRecordsToFirebase()}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                <CloudUpload size={13} class="shrink-0" aria-hidden="true" />
                <span>लोकल डेटा D1 में अपलोड करें</span>
              </button>
              <button
                type="button"
                onClick={() => void reloadFromFirebase()}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw size={13} class="shrink-0" aria-hidden="true" />
                <span>D1 से ताज़ा डेटा लाएँ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalState("firebaseModalOpen", false);
                  setPortalState("dedupeModalOpen", true);
                }}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs font-extrabold text-rose-900 hover:bg-rose-100"
              >
                <Eraser size={13} class="shrink-0" aria-hidden="true" />
                <span>डुप्लिकेट जांचें व साफ़ करें</span>
              </button>
              <button
                type="button"
                onClick={copyShareLink}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 text-xs font-extrabold text-sky-900 hover:bg-sky-100"
              >
                <Share2 size={13} class="shrink-0" aria-hidden="true" />
                <span>ऑटो-कनेक्ट लिंक कॉपी करें</span>
              </button>
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-stone-100 pt-3">
              <button
                type="button"
                onClick={() => setPortalState("firebaseModalOpen", false)}
                class="min-h-10 cursor-pointer rounded-xl border border-stone-300 px-4 text-xs font-bold text-stone-700 hover:bg-stone-100"
              >
                रद्द करें
              </button>
              <button
                type="submit"
                class="min-h-10 cursor-pointer rounded-xl bg-emerald-800 px-5 text-xs font-extrabold text-white hover:bg-emerald-900"
              >
                सेव व कनेक्ट करें
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}

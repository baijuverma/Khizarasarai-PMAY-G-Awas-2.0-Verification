import { Show, createEffect, createSignal, createUniqueId, type JSX } from "solid-js";
import { CloudUpload, Database, Eraser, RefreshCw, Share2, X } from "lucide-solid";
import {
  PORTAL_ROOT,
  fbConnected,
  fbDatabaseUrl,
  fbRecordsNode,
  fbRemoteRecordCount,
  initFirebaseFromUrl,
  normalizeFirebaseUrl,
  portalState,
  pushAllRecordsToFirebase,
  reloadFromFirebase,
  setPortalState,
} from "@shared/db";
import {
  FIREBASE_CONFIG_STORAGE_KEY,
  copyTextSafe,
  isSuperMasterUser,
  showToast,
} from "@shared/lib";

function parseFirebaseConfigInput(rawText: string): string | null {
  const txt = rawText.trim();
  if (!txt) return null;
  if (/^https?:\/\//i.test(txt) || (txt.includes("firebaseio.com") && !txt.includes("{"))) {
    return normalizeFirebaseUrl(txt) || null;
  }
  try {
    const parsed = JSON.parse(txt) as { databaseURL?: string };
    if (parsed?.databaseURL) {
      return normalizeFirebaseUrl(parsed.databaseURL) || null;
    }
  } catch {
    const match = txt.match(/https?:\/\/[^\s"',}]+firebase[^\s"',}]*/i);
    if (match) return normalizeFirebaseUrl(match[0]) || null;
  }
  return null;
}

export function FirebaseSetupModal(): JSX.Element {
  const taId = createUniqueId();
  const [configText, setConfigText] = createSignal("");

  createEffect(() => {
    if (portalState.firebaseModalOpen) {
      setConfigText(JSON.stringify({ databaseURL: fbDatabaseUrl() }, null, 2));
    }
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const url = parseFirebaseConfigInput(configText());
    if (!url) {
      showToast("कृपया सही Firebase databaseURL दर्ज करें", "warn");
      return;
    }
    try {
      localStorage.setItem(FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify({ databaseURL: url }));
    } catch {
      // ignore
    }
    setPortalState("firebaseModalOpen", false);
    initFirebaseFromUrl(url);
    showToast("Firebase Live से कनेक्ट हो गया!");
  };

  const copyShareLink = () => {
    const urlObj = new URL(window.location.href);
    urlObj.searchParams.delete("shareMobile");
    urlObj.searchParams.set("fb", fbDatabaseUrl());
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
                <span>Firebase Realtime Database सेटअप</span>
              </h3>
              <p class="text-xs text-stone-500">
                केवल मास्टर एडमिन के लिए — सभी डिवाइस पर लाइव सिंक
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
                  <span>{fbConnected() ? "Firebase Live कनेक्टेड" : "Local Mode"}</span>
                </span>
              </div>
              <div class="mt-0.5 break-all">
                <strong>Database URL:</strong> {fbDatabaseUrl()}
              </div>
              <div class="tabular-metrics mt-0.5">
                <strong>सक्रिय पाथ:</strong> {PORTAL_ROOT}/{fbRecordsNode()} •{" "}
                <strong>सर्वर रिकॉर्ड:</strong> {fbRemoteRecordCount()} •{" "}
                <strong>लोकल रिकॉर्ड:</strong> {portalState.records.length}
              </div>
            </div>

            <div>
              <label for={taId} class="mb-1.5 block text-xs font-extrabold text-stone-800">
                Firebase Config JSON या databaseURL पेस्ट करें
              </label>
              <textarea
                id={taId}
                rows={4}
                value={configText()}
                onInput={(e) => setConfigText(e.currentTarget.value)}
                class="w-full rounded-2xl border border-stone-300 bg-white p-3 font-mono text-xs text-stone-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void pushAllRecordsToFirebase()}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                <CloudUpload size={13} class="shrink-0" aria-hidden="true" />
                <span>लोकल डेटा सुरक्षित मर्ज करें</span>
              </button>
              <button
                type="button"
                onClick={() => void reloadFromFirebase()}
                class="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw size={13} class="shrink-0" aria-hidden="true" />
                <span>Firebase से रीलोड</span>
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

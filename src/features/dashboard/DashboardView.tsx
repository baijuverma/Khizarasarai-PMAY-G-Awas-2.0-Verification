import { For, Show, createMemo, type JSX } from "solid-js";
import {
  BadgeCheck,
  CircleCheck,
  CircleX,
  Clock,
  PlaneTakeoff,
  Send,
  Users,
} from "lucide-solid";
import {
  fbConnected,
  fbRecordsLoading,
  fbRemoteRecordCount,
  filteredRecords,
  idbHydrating,
  portalMetrics,
  portalState,
  pushAllRecordsToFirebase,
  setPortalState,
  warmSummaryCache,
} from "@shared/db";
import {
  analyzeDuplicates,
  formatPanchayatDisplay,
  isSuperMasterUser,
  type BeneficiaryRecord,
  type MainTab,
} from "@shared/lib";

export interface SyncStatusBannerProps {
  onTriggerImportExcel: () => void;
}

export function SyncStatusBanner(props: SyncStatusBannerProps): JSX.Element {
  const isSuper = () => isSuperMasterUser(portalState.auth);
  const dupReport = createMemo(() =>
    isSuper() && portalState.records.length > 0
      ? analyzeDuplicates(portalState.records)
      : { keepList: [], removeList: [] },
  );

  return (
    <Show when={isSuper()}>
      <Show
        when={dupReport().removeList.length > 0}
        fallback={
          <Show
            when={
              fbConnected() &&
              !fbRecordsLoading() &&
              !idbHydrating() &&
              !warmSummaryCache() &&
              portalState.records.length === 0
            }
            fallback={
              <Show
                when={
                  fbConnected() &&
                  !fbRecordsLoading() &&
                  !idbHydrating() &&
                  portalState.records.length > fbRemoteRecordCount() &&
                  portalState.records.length > 0
                }
              >
                <div class="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-sm">
                  <div>
                    <div class="font-extrabold">
                      ☁️ इस डिवाइस में {portalState.records.length} रिकॉर्ड हैं जबकि Firebase सर्वर पर{" "}
                      {fbRemoteRecordCount()} रिकॉर्ड हैं।
                    </div>
                    <div class="mt-0.5 text-[11px] text-amber-800">
                      सभी मोबाइल व पब्लिक व्यू पर पूरा डेटा दिखाने के लिए एक बार सुरक्षित सिंक करें।
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void pushAllRecordsToFirebase()}
                    class="min-h-9 cursor-pointer rounded-xl bg-emerald-800 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-900"
                  >
                    ☁️ {portalState.records.length} रिकॉर्ड Firebase पर भेजें
                  </button>
                </div>
              </Show>
            }
          >
            <div class="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 shadow-sm">
              <div>
                <div class="font-extrabold">📤 अभी पोर्टल में 0 रिकॉर्ड हैं।</div>
                <div class="mt-0.5 text-[11px] text-sky-800">
                  अपनी लाभुक Excel / CSV फ़ाइल अपलोड करें — सभी रिकॉर्ड सीधे Firebase Live पर सेव हो जाएंगे।
                </div>
              </div>
              <button
                type="button"
                onClick={props.onTriggerImportExcel}
                class="min-h-9 cursor-pointer rounded-xl bg-sky-700 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-sky-800"
              >
                📤 Excel सूची अपलोड करें
              </button>
            </div>
          </Show>
        }
      >
        <div class="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-950 shadow-sm">
          <div>
            <div class="font-extrabold">
              🧹 {dupReport().removeList.length} डुप्लिकेट / कचरा रिकॉर्ड मिले (
              {portalState.records.length} → {dupReport().keepList.length} साफ़ रिकॉर्ड)।
            </div>
            <div class="mt-0.5 text-[11px] text-rose-800">
              आप पहले सभी अतिरिक्त/डुप्लिकेट रिकॉर्ड की सूची देख सकते हैं और फिर सुरक्षित मर्ज के साथ केवल उन्हें हटा सकते हैं।
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPortalState("dedupeModalOpen", true)}
            class="min-h-9 cursor-pointer rounded-xl bg-rose-700 px-4 text-xs font-extrabold text-white shadow-sm hover:bg-rose-800"
          >
            🧹 डुप्लिकेट देखें व साफ़ करें ({dupReport().removeList.length})
          </button>
        </div>
      </Show>
    </Show>
  );
}

export function DashboardView(): JSX.Element {
  const warm = () => (portalState.records.length === 0 ? warmSummaryCache() : null);

  const stats = createMemo(() => warm()?.kpi ?? portalMetrics().kpi);

  const rows = createMemo(() => warm()?.panchayatRows ?? portalMetrics().panchayatRows);

  const jumpTo = (target: "all" | "pending" | "verified" | "eligible" | "drda" | "ineligible" | "migrated") => {
    if (target === "pending") {
      setPortalState("activeTab", "pending");
    } else if (target === "drda") {
      setPortalState("activeTab", "drda");
    } else if (target === "eligible" || target === "ineligible" || target === "migrated" || target === "verified") {
      setPortalState("verifiedSubfilter", target === "verified" ? "all" : target);
      setPortalState("activeTab", "verified");
    } else {
      setPortalState("activeTab", "jctable");
    }
  };

  const selectPanchayatRow = (gpCode: string) => {
    setPortalState("filters", "panchayat", gpCode);
    setPortalState("activeTab", "pending");
  };

  const searchPreview = createMemo(() => {
    const q = portalState.filters.search.trim();
    if (!q) return null;
    const list = filteredRecords();
    return { total: list.length, items: list.slice(0, 8) };
  });

  const getTargetTabForRecord = (r: BeneficiaryRecord): { tab: MainTab; label: string; tone: string } => {
    if (r.districtSanctioned) {
      return { tab: "sanctioned", label: "🏛️ जिला से स्वीकृत", tone: "bg-emerald-100 text-emerald-900" };
    }
    if (r.sentToDrda) {
      return { tab: "drda", label: "📤 Sent to DRDA", tone: "bg-purple-100 text-purple-900" };
    }
    if (r.holdFromDrda) {
      return { tab: "hold", label: "⏸ Hold", tone: "bg-orange-100 text-orange-900" };
    }
    if (r.status === "pending") {
      return { tab: "pending", label: "⏳ लंबित", tone: "bg-amber-100 text-amber-900" };
    }
    if (r.status === "ineligible") {
      return { tab: "verified", label: "🚫 अयोग्य", tone: "bg-rose-100 text-rose-900" };
    }
    if (r.status === "migrated") {
      return { tab: "verified", label: "🧳 अस्थाई पलायन", tone: "bg-sky-100 text-sky-900" };
    }
    return { tab: "verified", label: "✅ योग्य", tone: "bg-emerald-100 text-emerald-900" };
  };

  return (
    <section class="space-y-5">
      <Show when={fbRecordsLoading() && portalState.records.length === 0 && !warmSummaryCache()}>
        <div class="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-extrabold text-emerald-900 shadow-xs">
          <span class="h-3 w-3 animate-pulse rounded-full bg-emerald-600" />
          <span>⏳ Firebase Live से लाभुक सूची लोड हो रही है — कृपया 2–3 सेकंड प्रतीक्षा करें...</span>
        </div>
      </Show>

      <Show when={searchPreview()}>
        {(preview) => (
          <div class="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
            <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div class="text-xs font-extrabold text-emerald-950">
                🔍 त्वरित खोज परिणाम — कुल {preview().total} लाभुक मिले
              </div>
              <span class="text-[11px] font-bold text-emerald-800">
                किसी भी लाभुक पर क्लिक करके सीधे उसकी सूची खोलें →
              </span>
            </div>
            <Show
              when={preview().items.length > 0}
              fallback={
                <div class="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs font-bold text-stone-500">
                  "{portalState.filters.search}" के लिए कोई लाभुक नहीं मिला।
                </div>
              }
            >
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <For each={preview().items}>
                  {(rec) => {
                    const meta = getTargetTabForRecord(rec);
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (meta.tab === "verified") {
                            setPortalState("verifiedSubfilter", "all");
                          }
                          setPortalState("activeTab", meta.tab);
                        }}
                        class="min-w-0 cursor-pointer rounded-2xl border border-stone-200 bg-white p-3 text-left shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50/30"
                      >
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0 truncate text-xs font-extrabold text-stone-900">
                            {rec.name || "—"}
                          </div>
                          <span
                            class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${meta.tone}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div class="mt-0.5 truncate text-[11px] font-semibold text-stone-500">
                          पिता/पति: {rec.father || "—"}
                        </div>
                        <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-stone-600">
                          <span class="truncate">
                            {formatPanchayatDisplay(rec.panchayat, portalState.masterPanchayats)}
                          </span>
                          <Show when={rec.village}>
                            <span class="truncate">• {rec.village}</span>
                          </Show>
                        </div>
                        <div class="tabular-metrics mt-1 truncate text-[10px] font-bold text-emerald-800">
                          ID: {rec.regNo || rec.id || "—"} {rec.jobCard ? `• JC: ${rec.jobCard}` : ""}
                        </div>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        )}
      </Show>

      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        <button
          type="button"
          onClick={() => jumpTo("all")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-stone-400" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">कुल सर्वे सूची</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-600"
            >
              <Users size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().total}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-stone-500 group-hover:text-stone-700">
            सभी लाभुक देखें →
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("pending")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-amber-500" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">लंबित (Pending)</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700"
            >
              <Clock size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().pending}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-amber-700">सत्यापन बाकी →</div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("verified")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-emerald-600" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">कुल सत्यापित</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"
            >
              <CircleCheck size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().verified}
          </div>
          <div class="tabular-metrics mt-1.5 text-[11px] font-bold text-emerald-700">
            {stats().pct}% पूर्ण →
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("eligible")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-teal-600" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">योग्य (Eligible)</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"
            >
              <BadgeCheck size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().nonDrdaEligible}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-teal-700">योग्य सूची देखें →</div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("drda")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-700"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-purple-600" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">Sent to DRDA</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700"
            >
              <Send size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().drda}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-purple-700">DRDA सूची देखें →</div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("ineligible")}
          class="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-rose-600" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">अयोग्य (Ineligible)</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700"
            >
              <CircleX size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().ineligible}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-rose-700">अयोग्य सूची देखें →</div>
        </button>

        <button
          type="button"
          onClick={() => jumpTo("migrated")}
          class="group relative col-span-2 flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 sm:col-span-1"
        >
          <span aria-hidden="true" class="absolute inset-x-0 top-0 h-0.5 bg-indigo-600" />
          <div class="flex items-start justify-between gap-2">
            <span class="min-w-0 text-xs font-bold leading-snug text-stone-600">अस्थाई पलायन</span>
            <span
              aria-hidden="true"
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700"
            >
              <PlaneTakeoff size={13} />
            </span>
          </div>
          <div class="tabular-metrics mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
            {stats().migrated}
          </div>
          <div class="mt-1.5 text-[11px] font-bold text-indigo-700">पलायन सूची देखें →</div>
        </button>
      </div>

      <div class="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-4">
          <div>
            <h2 class="text-sm font-extrabold text-stone-900">पंचायतवार सत्यापन एवं जॉब कार्ड प्रगति</h2>
            <p class="text-[11px] font-medium text-stone-500">
              किसी भी पंचायत पर क्लिक करके सीधे उसकी सूची खोलें
            </p>
          </div>
          <span class="tabular-metrics rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
            जॉब कार्ड अपडेट: {stats().jcDone} / {stats().total}
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[740px] text-left text-xs">
            <thead class="border-b border-stone-200 bg-stone-50 text-[11px] font-extrabold text-stone-600">
              <tr>
                <th class="px-4 py-3">पंचायत</th>
                <th class="px-4 py-3">सहायक</th>
                <th class="px-3 py-3 text-center">कुल</th>
                <th class="px-3 py-3 text-center">लंबित</th>
                <th class="px-3 py-3 text-center">योग्य</th>
                <th class="px-3 py-3 text-center">Sent to DRDA</th>
                <th class="px-3 py-3 text-center">अयोग्य</th>
                <th class="px-3 py-3 text-center">पलायन</th>
                <th class="px-3 py-3 text-center">जॉब कार्ड</th>
                <th class="px-4 py-3 text-center">VB-G RAM G</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <Show
                when={rows().length > 0}
                fallback={
                  <tr>
                    <td colspan="10" class="px-4 py-8 text-center text-xs font-bold text-stone-400">
                      कोई रिकॉर्ड नहीं मिला
                    </td>
                  </tr>
                }
              >
                <For each={rows()}>
                  {(row) => (
                    <tr class="transition hover:bg-stone-50">
                      <td class="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => selectPanchayatRow(row.code)}
                          class="cursor-pointer text-left font-extrabold text-emerald-900 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-700"
                        >
                          {formatPanchayatDisplay(row.code, portalState.masterPanchayats)}
                        </button>
                      </td>
                      <td class="px-4 py-3 font-semibold text-stone-600">{row.sahayakName}</td>
                      <td class="tabular-metrics px-3 py-3 text-center font-extrabold text-stone-900">
                        {row.total}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-bold text-amber-700">
                        {row.pending}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-bold text-emerald-700">
                        {row.eligible}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-extrabold text-purple-800">
                        {row.drda}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-bold text-rose-700">
                        {row.ineligible}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-bold text-indigo-700">
                        {row.migrated}
                      </td>
                      <td class="tabular-metrics px-3 py-3 text-center font-bold text-sky-800">
                        {row.jcDone}
                      </td>
                      <td class="px-4 py-3 text-center">
                        <a
                          href={row.vbUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                        >
                          🔗 रजिस्टर
                        </a>
                      </td>
                    </tr>
                  )}
                </For>
              </Show>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import {
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  FolderUp,
  PlaneTakeoff,
  Sparkles,
  Table2,
  TriangleAlert,
  X,
} from "lucide-solid";
import {
  bulkSaveJobCardMap,
  filteredRecords,
  getVbgramgUrlForRecord,
  portalState,
  saveRecordJobCard,
  setPortalState,
  setSelectionIds,
  toggleSelectionId,
} from "@shared/db";
import {
  PAGE_SIZE_TABLE,
  getJobCardSuggestionsForRecord,
  getVillagePrefix,
  hasActualJobCard,
  isMasterUser,
  isReadOnlyUser,
  validateJobCardCode,
  type BeneficiaryRecord,
} from "@shared/lib";
import { BeneficiarySearchBar, PaginationBar } from "@shared/ui";

export interface JobCardTableViewProps {
  onTriggerJcDirectory: () => void;
}

export function JobCardTableView(props: JobCardTableViewProps): JSX.Element {
  const readOnly = () => isReadOnlyUser(portalState.auth);
  const isMaster = () => isMasterUser(portalState.auth);

  const [draftValues, setDraftValues] = createSignal<Record<string, string>>({});
  const [openDropdownId, setOpenDropdownId] = createSignal<string | null>(null);
  const [dropdownQueries, setDropdownQueries] = createSignal<Record<string, string>>({});
  let tableWrapRef: HTMLDivElement | undefined;

  onMount(() => {
    const onDocClick = (e: MouseEvent) => {
      if (openDropdownId() && tableWrapRef && !tableWrapRef.contains(e.target as Node)) {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener("click", onDocClick);
    onCleanup(() => document.removeEventListener("click", onDocClick));
  });

  const paginated = createMemo(() => {
    const list = filteredRecords();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE_TABLE));
    const page = Math.min(Math.max(1, portalState.pages.jctable), totalPages);
    const start = (page - 1) * PAGE_SIZE_TABLE;
    return {
      total: list.length,
      page,
      start,
      items: list.slice(start, start + PAGE_SIZE_TABLE),
    };
  });

  const editingSet = createMemo(() => new Set(portalState.editingTableRows));

  const allPageSelected = createMemo(() => {
    const items = paginated().items;
    const set = editingSet();
    return !readOnly() && items.length > 0 && items.every((r) => set.has(r.id));
  });

  const toggleSelectAllPage = (checked: boolean) => {
    if (readOnly()) return;
    const pageIds = paginated().items.map((r) => r.id);
    if (checked) {
      setSelectionIds("editingTableRows", [...portalState.editingTableRows, ...pageIds]);
    } else {
      const pageSet = new Set(pageIds);
      setSelectionIds(
        "editingTableRows",
        portalState.editingTableRows.filter((id) => !pageSet.has(id)),
      );
    }
  };

  const getDraftOrInitial = (r: BeneficiaryRecord) => {
    const map = draftValues();
    if (map[r.id] !== undefined) return map[r.id];
    if (hasActualJobCard(r.jobCard)) return r.jobCard;
    return getVillagePrefix(
      r.panchayat,
      r.village,
      portalState.villageJobCardPrefixes,
      portalState.learnedVillagePrefixes,
      portalState.masterPanchayats,
    ).prefix;
  };

  const setDraftFor = (recId: string, val: string) => {
    setDraftValues((prev) => ({ ...prev, [recId]: val }));
  };

  const handleBulkSave = async () => {
    const entries = portalState.editingTableRows.map((recId) => {
      const rec = portalState.records.find((x) => x.id === recId);
      return {
        recId,
        value: rec ? getDraftOrInitial(rec) : (draftValues()[recId] ?? ""),
      };
    });
    await bulkSaveJobCardMap(entries);
  };

  return (
    <section class="space-y-4">
      <div class="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div class="space-y-3 border-b border-stone-200 bg-stone-50 px-4 py-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <h2 class="flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
                <Table2 size={15} class="shrink-0 text-[#1d5fa7]" aria-hidden="true" />
                <span>Update Job Card Number for New Survey (जॉब कार्ड टेबल)</span>
              </h2>
              <p class="mt-1 text-[11px] font-bold text-emerald-700">
                यदि कोई लाभुक सूची में नहीं दिख रहा हो, तो नीचे खोज बॉक्स में Awaas+ ID या नाम दर्ज करें।
              </p>
              <p class="mt-0.5 text-[11px] font-bold text-rose-600">
                नोट: जॉब कार्ड एडिट करने के लिए "Select to Edit/Enter" बॉक्स में टिक (☑) करें, फिर जॉब कार्ड
                चुनें/दर्ज करें और Submit दबाएं (या एक साथ कई पंक्तियों में टिक करके ऊपर से Bulk Submit करें)।
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Show when={isMaster()}>
                <button
                  type="button"
                  onClick={props.onTriggerJcDirectory}
                  class="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-[11px] font-extrabold text-sky-900 hover:bg-sky-100"
                >
                  <FolderUp size={13} class="shrink-0" aria-hidden="true" />
                  <span>जॉब कार्ड लिस्ट अपलोड (Dropdown हेतु)</span>
                </button>
              </Show>
              <PaginationBar
                currentPage={paginated().page}
                totalItems={paginated().total}
                pageSize={PAGE_SIZE_TABLE}
                onPageChange={(p) => setPortalState("pages", "jctable", p)}
              />
            </div>
          </div>

          <BeneficiarySearchBar />

          <Show when={!readOnly() && portalState.editingTableRows.length > 0}>
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/90 px-3.5 py-2.5 text-xs">
              <div class="flex flex-wrap items-center gap-2">
                <span class="tabular-metrics rounded-full bg-white px-3 py-1 font-extrabold text-sky-950 shadow-sm">
                  {portalState.editingTableRows.length} लाभुक चयनित
                </span>
                <span class="text-[11px] font-semibold text-sky-800">
                  चयनित सभी पंक्तियों के जॉब कार्ड एक साथ सेव या रद्द करें:
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleBulkSave()}
                  class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  <Check size={13} strokeWidth={2.6} class="shrink-0" aria-hidden="true" />
                  <span>सभी चयनित Submit करें</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectionIds("editingTableRows", []);
                    setOpenDropdownId(null);
                  }}
                  class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#d9534f] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-700"
                >
                  <X size={13} strokeWidth={2.6} class="shrink-0" aria-hidden="true" />
                  <span>सभी चयनित Cancel</span>
                </button>
              </div>
            </div>
          </Show>
        </div>

        <div ref={tableWrapRef} class={`overflow-x-auto ${openDropdownId() ? "pb-56" : ""}`}>
          <table class="w-full min-w-[1020px] border-collapse text-left text-xs">
            <thead class="bg-[#1d5fa7] text-[11px] font-extrabold text-white">
              <tr>
                <th class="w-14 border border-[#154c87] px-2.5 py-3 text-center">S. No.</th>
                <th class="w-36 border border-[#154c87] px-3 py-3">Awaasplus ID</th>
                <th class="w-44 border border-[#154c87] px-3 py-3">Name of Head of House Hold</th>
                <th class="w-40 border border-[#154c87] px-3 py-3">Father/Husband Name</th>
                <th class="w-24 border border-[#154c87] px-2.5 py-3 text-center">
                  <div class="flex flex-col items-center gap-1">
                    <span>Select to Edit/Enter</span>
                    <input
                      type="checkbox"
                      disabled={readOnly() || paginated().items.length === 0}
                      checked={allPageSelected()}
                      onChange={(e) => toggleSelectAllPage(e.currentTarget.checked)}
                      title="इस पेज के सभी लाभुकों को चुनें/हटाएं"
                      class="h-3.5 w-3.5 cursor-pointer rounded border-white accent-emerald-400"
                    />
                  </div>
                </th>
                <th class="min-w-[300px] border border-[#154c87] px-3 py-3">Job Card Number</th>
                <th class="w-52 border border-[#154c87] px-3 py-3">Status</th>
                <th class="w-44 border border-[#154c87] px-3 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200 bg-white">
              <Show
                when={paginated().items.length > 0}
                fallback={
                  <tr>
                    <td colspan="8" class="px-4 py-8 text-center text-xs font-bold text-stone-400">
                      कोई रिकॉर्ड नहीं मिला
                    </td>
                  </tr>
                }
              >
                <For each={paginated().items}>
                  {(r, idx) => {
                    const isEditing = () => !readOnly() && editingSet().has(r.id);
                    const hasJc = () => hasActualJobCard(r.jobCard);
                    const prefObj = createMemo(() =>
                      getVillagePrefix(
                        r.panchayat,
                        r.village,
                        portalState.villageJobCardPrefixes,
                        portalState.learnedVillagePrefixes,
                        portalState.masterPanchayats,
                      ),
                    );
                    const jcValidation = createMemo(() =>
                      validateJobCardCode(
                        r,
                        portalState.villageJobCardPrefixes,
                        portalState.learnedVillagePrefixes,
                        portalState.masterPanchayats,
                      ),
                    );
                    const vbUrl = createMemo(() => getVbgramgUrlForRecord(r.panchayat, r.jobCard));
                    const isDropOpen = () => isEditing() && openDropdownId() === r.id;

                    const query = () => dropdownQueries()[r.id] ?? r.name ?? "";
                    const suggestions = createMemo(() =>
                      isDropOpen()
                        ? getJobCardSuggestionsForRecord(
                            r,
                            portalState.jcDirectory,
                            portalState.records,
                            portalState.masterPanchayats,
                            query(),
                          )
                        : [],
                    );

                    createEffect(() => {
                      if (!isEditing()) {
                        setDraftValues((prev) => {
                          if (prev[r.id] === undefined) return prev;
                          const next = { ...prev };
                          delete next[r.id];
                          return next;
                        });
                      }
                    });

                    return (
                      <tr class={isEditing() ? "bg-sky-50/40" : "hover:bg-stone-50"}>
                        <td class="tabular-metrics border border-stone-200 px-2.5 py-2.5 text-center font-bold text-stone-600">
                          {paginated().start + idx() + 1}
                        </td>
                        <td class="border border-stone-200 px-3 py-2.5 font-mono text-[11px] font-bold text-stone-800">
                          {r.regNo || r.id}
                        </td>
                        <td class="border border-stone-200 px-3 py-2.5 font-bold text-stone-900">
                          {r.name || "-"}
                        </td>
                        <td class="border border-stone-200 px-3 py-2.5 text-stone-700">
                          {r.father || "-"}
                        </td>
                        <td class="border border-stone-200 px-2.5 py-2.5 text-center">
                          <Show
                            when={!readOnly()}
                            fallback={
                              <span class="text-[10px] font-bold text-stone-400">Read-Only</span>
                            }
                          >
                            <input
                              type="checkbox"
                              checked={isEditing()}
                              onChange={() => {
                                toggleSelectionId("editingTableRows", r.id);
                                if (openDropdownId() === r.id) setOpenDropdownId(null);
                              }}
                              title="एडिट करने के लिए टिक करें"
                              class="h-4 w-4 cursor-pointer rounded border-stone-400 accent-[#1d5fa7]"
                            />
                          </Show>
                        </td>

                        <td class="border border-stone-200 px-3 py-2.5 align-top">
                          <Show
                            when={isEditing()}
                            fallback={
                              <div
                                class={`font-mono text-xs ${
                                  hasJc()
                                    ? "font-extrabold text-stone-900"
                                    : "font-medium text-stone-400"
                                }`}
                              >
                                {r.jobCard || "—"}
                              </div>
                            }
                          >
                            <div class="relative">
                              <div class="flex items-center">
                                <input
                                  type="text"
                                  value={getDraftOrInitial(r)}
                                  onFocus={() => setOpenDropdownId(r.id)}
                                  onInput={(e) => setDraftFor(r.id, e.currentTarget.value)}
                                  placeholder="Search Job Card By name or Job card Number"
                                  class="min-h-9 w-full rounded-l-md border border-stone-400 bg-white px-2.5 font-mono text-xs font-bold text-stone-900 focus:border-[#1d5fa7] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  aria-label="जॉब कार्ड सूची खोलें"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenDropdownId((prev) => (prev === r.id ? null : r.id));
                                  }}
                                  class="flex min-h-9 w-8 shrink-0 cursor-pointer items-center justify-center rounded-r-md border border-l-0 border-stone-400 bg-stone-100 text-xs font-bold text-stone-700 hover:bg-stone-200"
                                >
                                  <ChevronDown size={13} class="shrink-0" aria-hidden="true" />
                                </button>
                              </div>

                              <Show when={isDropOpen()}>
                                <div class="absolute left-0 right-0 top-full z-40 mt-0.5 overflow-hidden rounded-md border border-stone-400 bg-white shadow-xl">
                                  <div class="border-b border-stone-200 bg-stone-50 p-1.5">
                                    <input
                                      type="text"
                                      value={query()}
                                      onInput={(e) =>
                                        setDropdownQueries((prev) => ({
                                          ...prev,
                                          [r.id]: e.currentTarget.value,
                                        }))
                                      }
                                      placeholder="नाम या जॉब कार्ड नंबर से खोजें..."
                                      class="min-h-8 w-full rounded border border-stone-300 bg-white px-2 text-xs text-stone-900 focus:border-[#1d5fa7] focus:outline-none"
                                    />
                                  </div>
                                  <div class="max-h-56 overflow-y-auto">
                                    <Show when={prefObj().isVillageExact}>
                                      <button
                                        type="button"
                                        onClick={() => setDraftFor(r.id, prefObj().prefix)}
                                        class="flex w-full cursor-pointer items-center justify-between border-b border-sky-100 bg-sky-50/80 px-3 py-2 text-left text-[11px] font-extrabold text-sky-900 hover:bg-sky-100"
                                      >
                                        <span class="inline-flex items-center gap-1">
                                          <Sparkles
                                            size={12}
                                            class="shrink-0 text-sky-700"
                                            aria-hidden="true"
                                          />
                                          <span>ग्राम कोड ऑटो-फिल: {prefObj().prefix}</span>
                                        </span>
                                        <span class="rounded bg-white px-1.5 py-0.5 text-[10px]">
                                          नंबर लिखें
                                        </span>
                                      </button>
                                    </Show>
                                    <Show
                                      when={suggestions().length > 0}
                                      fallback={
                                        <div class="px-3 py-3 text-[11px] font-medium text-stone-500">
                                          इस नाम या नंबर से कोई जॉब कार्ड नहीं मिला — ऊपर बॉक्स में सीधे नंबर
                                          टाइप करें।
                                        </div>
                                      }
                                    >
                                      <For each={suggestions()}>
                                        {(it) => (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setDraftFor(r.id, it.jobCard);
                                              setOpenDropdownId(null);
                                            }}
                                            class="block w-full cursor-pointer border-b border-stone-100 px-3 py-2 text-left text-[11px] font-semibold text-stone-800 transition hover:bg-[#1d5fa7] hover:text-white"
                                          >
                                            {it.label}
                                          </button>
                                        )}
                                      </For>
                                    </Show>
                                  </div>
                                </div>
                              </Show>
                            </div>
                          </Show>

                          <Show when={!jcValidation().valid}>
                            <div class="mt-1 flex items-center gap-1 text-[10px] font-extrabold text-rose-700">
                              <TriangleAlert size={11} class="shrink-0" aria-hidden="true" />
                              <span>{jcValidation().message}</span>
                            </div>
                          </Show>
                          <Show
                            when={
                              jcValidation().valid &&
                              isEditing() &&
                              !hasJc() &&
                              prefObj().isVillageExact
                            }
                          >
                            <div class="mt-1 text-[10px] font-bold text-sky-700">
                              ग्राम कोड ऑटो-फिल ({prefObj().prefix})
                            </div>
                          </Show>
                        </td>

                        <td class="border border-stone-200 px-3 py-2.5">
                          <div class="space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <Show when={r.status === "eligible"}>
                                <span class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                  <Check
                                    size={10}
                                    strokeWidth={2.7}
                                    class="shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>योग्य</span>
                                </span>
                              </Show>
                              <Show when={r.status === "ineligible"}>
                                <span class="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-800">
                                  <X
                                    size={10}
                                    strokeWidth={2.7}
                                    class="shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>अयोग्य</span>
                                </span>
                              </Show>
                              <Show when={r.status === "migrated"}>
                                <span class="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                                  <PlaneTakeoff size={10} class="shrink-0" aria-hidden="true" />
                                  <span>पलायन</span>
                                </span>
                              </Show>
                              <Show when={r.status === "pending"}>
                                <span class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  <Clock size={10} class="shrink-0" aria-hidden="true" />
                                  <span>लंबित</span>
                                </span>
                              </Show>
                              <span class="text-[11px] font-bold text-stone-700">
                                {r.panchayat}
                                {r.village ? ` (${r.village})` : ""}
                              </span>
                            </div>
                            <div
                              class={`text-[11px] font-semibold ${
                                hasJc() ? "text-emerald-700" : "text-stone-500"
                              }`}
                            >
                              {hasJc() ? "Job Card Updated" : "Job card has not been updated yet."}
                            </div>
                          </div>
                        </td>

                        <td class="border border-stone-200 px-3 py-2.5 text-center">
                          <Show
                            when={isEditing()}
                            fallback={
                              <div class="flex flex-col items-center gap-1">
                                <a
                                  href={vbUrl()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                                >
                                  <ExternalLink size={11} class="shrink-0" aria-hidden="true" />
                                  <span>VB-G RAM G</span>
                                </a>
                              </div>
                            }
                          >
                            <div class="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (saveRecordJobCard(r.id, getDraftOrInitial(r))) {
                                    setOpenDropdownId(null);
                                  }
                                }}
                                class="min-h-8 cursor-pointer rounded-md bg-[#46b8da] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-sky-600"
                              >
                                Submit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  toggleSelectionId("editingTableRows", r.id);
                                  if (openDropdownId() === r.id) setOpenDropdownId(null);
                                }}
                                class="min-h-8 cursor-pointer rounded-md bg-[#d9534f] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-700"
                              >
                                Cancel
                              </button>
                              <a
                                href={vbUrl()}
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex min-h-7 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 text-[10px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                              >
                                <ExternalLink size={10} class="shrink-0" aria-hidden="true" />
                                <span>VB-G RAM G</span>
                              </a>
                            </div>
                          </Show>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </Show>
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-center gap-2 border-t border-stone-200 bg-stone-50 px-4 py-3 text-xs">
          <PaginationBar
            currentPage={paginated().page}
            totalItems={paginated().total}
            pageSize={PAGE_SIZE_TABLE}
            onPageChange={(p) => setPortalState("pages", "jctable", p)}
          />
        </div>
      </div>
    </section>
  );
}

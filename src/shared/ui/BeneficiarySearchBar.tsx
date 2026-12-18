import {
  For,
  Show,
  createMemo,
  createUniqueId,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import {
  CircleCheck,
  CirclePause,
  Clock,
  Landmark,
  Search,
  Send,
  Table2,
  X,
} from "lucide-solid";
import {
  portalMetrics,
  portalState,
  setPortalState,
  warmSummaryCache,
} from "@shared/db";
import type { MainTab } from "@shared/lib";

export interface BeneficiarySearchBarProps {
  class?: string;
}

/**
 * Reusable live beneficiary search bar with global `/`, `Ctrl+K`, and
 * type-anywhere shortcuts plus cross-tab match counts.
 */
export function BeneficiarySearchBar(props: BeneficiarySearchBarProps): JSX.Element {
  const searchId = createUniqueId();
  let searchInputRef: HTMLInputElement | undefined;

  const warm = () => (portalState.records.length === 0 ? warmSummaryCache() : null);
  const searchTabCounts = createMemo(() => warm()?.tabCounts ?? portalMetrics().tabCounts);

  const searchJumpTabs: Array<{
    key: MainTab;
    label: string;
    icon: () => JSX.Element;
    count: () => number;
  }> = [
    {
      key: "pending",
      label: "लंबित",
      icon: () => <Clock size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().pending,
    },
    {
      key: "verified",
      label: "सत्यापित",
      icon: () => <CircleCheck size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().verified,
    },
    {
      key: "hold",
      label: "Hold",
      icon: () => <CirclePause size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().hold,
    },
    {
      key: "drda",
      label: "DRDA",
      icon: () => <Send size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().drda,
    },
    {
      key: "sanctioned",
      label: "स्वीकृत",
      icon: () => <Landmark size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().sanctioned,
    },
    {
      key: "jctable",
      label: "जॉब कार्ड",
      icon: () => <Table2 size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().total,
    },
  ];

  const updateSearch = (value: string) => {
    setPortalState("filters", "search", value);
    setPortalState("pages", {
      pending: 1,
      verified: 1,
      hold: 1,
      drda: 1,
      sanctioned: 1,
      jctable: 1,
    });
  };

  onMount(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (!portalState.auth) return;
      if (
        portalState.firebaseModalOpen ||
        portalState.setupModalOpen ||
        portalState.dedupeModalOpen ||
        portalState.shareMobileModalOpen ||
        portalState.sanctionModal.open ||
        portalState.syncOverlay.open
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const targetEl = e.target as HTMLElement | null;
      const isEditable = (el: HTMLElement | null) => {
        if (!el) return false;
        const tag = el.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
      };

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }

      if (isEditable(activeEl) || isEditable(targetEl)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }

      if (e.key.length === 1 && !/\s/.test(e.key) && searchInputRef) {
        searchInputRef.focus();
        const len = searchInputRef.value.length;
        searchInputRef.setSelectionRange(len, len);
      }
    };

    window.addEventListener("keydown", onGlobalKeyDown, true);
    onCleanup(() => window.removeEventListener("keydown", onGlobalKeyDown, true));
  });

  return (
    <div class={`min-w-0 space-y-2 ${props.class ?? ""}`}>
      <label for={searchId} class="sr-only">
        लाभुक त्वरित खोज (Beneficiary Auto-Search)
      </label>
      <div class="relative flex h-10 items-center">
        <Search
          size={15}
          aria-hidden="true"
          class="pointer-events-none absolute left-3 text-emerald-700"
        />
        <input
          ref={searchInputRef}
          id={searchId}
          type="text"
          autocomplete="off"
          data-ui="beneficiary-search-input"
          value={portalState.filters.search}
          onInput={(e) => updateSearch(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && portalState.filters.search) {
              e.preventDefault();
              updateSearch("");
            }
          }}
          placeholder="लाभुक खोजें: नाम, पिता/पति, BH ID, जॉब कार्ड, गाँव, पंचायत, मोबाइल, आधार या रिमार्क्स..."
          class="h-10 w-full rounded-xl border-2 border-emerald-500/85 bg-white pl-9 pr-11 text-xs font-extrabold text-stone-900 placeholder:font-semibold placeholder:text-stone-400 shadow-2xs transition hover:border-emerald-600 focus:border-emerald-700 focus:ring-3 focus:ring-emerald-600/20 focus:outline-none"
        />
        <Show
          when={portalState.filters.search}
          fallback={
            <span
              aria-hidden="true"
              class="pointer-events-none absolute right-2.5 hidden items-center gap-1 text-[10px] font-bold text-stone-400 sm:inline-flex"
            >
              <kbd class="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono font-extrabold text-emerald-800">
                /
              </kbd>
            </span>
          }
        >
          <button
            type="button"
            aria-label="खोज साफ करें"
            onClick={() => {
              updateSearch("");
              searchInputRef?.focus();
            }}
            class="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg bg-rose-100 text-rose-700 transition hover:bg-rose-200 hover:text-rose-900 focus-visible:outline-2 focus-visible:outline-rose-600"
          >
            <X size={14} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </Show>
      </div>

      <Show when={portalState.filters.search.trim().length > 0}>
        <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-200 bg-white/95 px-3 py-2 text-[11px] shadow-2xs">
          <span class="font-extrabold text-emerald-900">खोज मिलान टैब:</span>
          <For each={searchJumpTabs}>
            {(item) => {
              const cnt = () => item.count();
              const active = () => portalState.activeTab === item.key;
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (item.key === "verified") {
                      setPortalState("verifiedSubfilter", "all");
                    }
                    setPortalState("activeTab", item.key);
                  }}
                  class={`tabular-metrics inline-flex min-h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                    active()
                      ? "bg-emerald-800 text-white shadow-xs"
                      : cnt() > 0
                        ? "border border-emerald-300 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100"
                        : "border border-stone-200 bg-stone-50 text-stone-400 hover:text-stone-600"
                  }`}
                >
                  {item.icon()}
                  <span>{item.label}</span>
                  <span>({cnt()})</span>
                </button>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}

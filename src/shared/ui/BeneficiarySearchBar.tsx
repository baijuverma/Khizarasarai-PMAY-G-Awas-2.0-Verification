import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import {
  CircleCheck,
  CirclePause,
  Clock,
  FilePenLine,
  Landmark,
  Search,
  Send,
  X,
} from "lucide-solid";
import { portalMetrics, portalState, setPortalState, warmSummaryCache } from "@shared/db";
import type { MainTab } from "@shared/lib";

export interface BeneficiarySearchBarProps {
  class?: string;
}

/**
 * Reusable live beneficiary search bar with persistent desktop auto-focus,
 * global `/`, `Ctrl+K`, and type-anywhere shortcuts plus cross-tab match counts.
 */
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "image",
  "range",
  "color",
  "hidden",
]);

const isTextEditable = (el: HTMLElement | null): boolean => {
  if (!el) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  if (el.tagName === "INPUT") {
    const type = ((el as HTMLInputElement).type || "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return false;
};

const isTouchPrimary = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;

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
      key: "noKhata",
      label: "बिना खाता/खेसरा",
      icon: () => <FilePenLine size={12} class="shrink-0" aria-hidden="true" />,
      count: () => searchTabCounts().noKhata ?? 0,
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
  ];

  const [inputText, setInputText] = createSignal(portalState.filters.search);
  let lastCommittedSearch = portalState.filters.search;
  let debounceTimer: number | undefined;
  let replaceOnNextType = portalState.filters.search.length > 0;

  const consumeFreshReplace = (inputEl: HTMLInputElement): boolean => {
    if (!replaceOnNextType || inputText().length === 0) return false;
    const selStart = inputEl.selectionStart ?? 0;
    const selEnd = inputEl.selectionEnd ?? 0;
    const hasPartialSelection =
      selStart !== selEnd && !(selStart === 0 && selEnd === inputEl.value.length);
    if (hasPartialSelection) {
      replaceOnNextType = false;
      return false;
    }
    replaceOnNextType = false;
    inputEl.value = "";
    setInputText("");
    return true;
  };

  const commitSearchNow = (value: string) => {
    if (debounceTimer) {
      window.clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
    if (value === lastCommittedSearch) return;
    lastCommittedSearch = value;
    setPortalState("filters", "search", value);
    setPortalState("pages", {
      pending: 1,
      verified: 1,
      noKhata: 1,
      hold: 1,
      drda: 1,
      sanctioned: 1,
      jctable: 1,
    });
  };

  const updateSearch = (value: string, immediate = false) => {
    if (value === "") {
      replaceOnNextType = false;
    }
    setInputText(value);
    if (immediate || value.trim() === "") {
      commitSearchNow(value);
      return;
    }
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = undefined;
      commitSearchNow(value);
    }, 120);
  };

  const clearSearchImmediately = () => {
    replaceOnNextType = false;
    updateSearch("", true);
  };

  createEffect(() => {
    const storeSearch = portalState.filters.search;
    if (storeSearch !== lastCommittedSearch) {
      lastCommittedSearch = storeSearch;
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
        debounceTimer = undefined;
      }
      setInputText(storeSearch);
      replaceOnNextType = storeSearch.length > 0;
    }
  });

  const hasBlockingModalOpen = () =>
    !portalState.auth ||
    portalState.firebaseModalOpen ||
    portalState.setupModalOpen ||
    portalState.dedupeModalOpen ||
    portalState.shareMobileModalOpen ||
    portalState.sanctionModal.open ||
    portalState.syncOverlay.open;

  const focusSearch = (selectAll = false) => {
    if (!searchInputRef || !searchInputRef.isConnected) return;
    if (hasBlockingModalOpen()) return;
    const wasFocused = document.activeElement === searchInputRef;
    if (!wasFocused) {
      searchInputRef.focus({ preventScroll: true });
    }
    const len = searchInputRef.value.length;
    if (selectAll && len > 0) {
      searchInputRef.select();
    } else if (!wasFocused) {
      searchInputRef.setSelectionRange(len, len);
    }
  };

  let pendingFocusRaf = 0;

  const scheduleReturnToSearch = () => {
    if (isTouchPrimary()) return;
    if (pendingFocusRaf) cancelAnimationFrame(pendingFocusRaf);
    pendingFocusRaf = requestAnimationFrame(() => {
      pendingFocusRaf = 0;
      if (hasBlockingModalOpen()) return;
      if (document.querySelector("[role='menu']")) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl === searchInputRef) return;
      if (isTextEditable(activeEl) || activeEl?.tagName === "SELECT") return;
      const selText = window.getSelection()?.toString();
      if (selText && selText.length > 0) return;
      focusSearch(false);
    });
  };

  let prevBlocked = hasBlockingModalOpen();
  createEffect(() => {
    const blocked = hasBlockingModalOpen();
    if (prevBlocked && !blocked) {
      if (inputText().length > 0) {
        replaceOnNextType = true;
      }
      scheduleReturnToSearch();
    }
    prevBlocked = blocked;
  });

  onMount(() => {
    // Focus search by default when tab/dashboard mounts on desktop
    scheduleReturnToSearch();

    const onGlobalClick = (e: MouseEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl || targetEl === searchInputRef) return;
      if (targetEl.closest("[data-search-clear='true']")) return;

      const clickedLabel = targetEl.closest("label") as HTMLLabelElement | null;
      const labelCtrl = clickedLabel?.control as HTMLElement | null;
      if (labelCtrl === searchInputRef) return;

      if (inputText().length > 0) {
        replaceOnNextType = true;
      }

      if (isTouchPrimary()) return;

      // Keep focus inside native selects, text inputs, and textareas
      if (targetEl.closest("select, textarea, [contenteditable='true'], [contenteditable='']")) {
        return;
      }
      const clickedInput = targetEl.closest("input") as HTMLInputElement | null;
      if (clickedInput && isTextEditable(clickedInput)) return;

      if (labelCtrl && (isTextEditable(labelCtrl) || labelCtrl.tagName === "SELECT")) return;

      scheduleReturnToSearch();
    };

    const onGlobalChange = (e: Event) => {
      if (isTouchPrimary() || hasBlockingModalOpen()) return;
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl) return;
      if (targetEl.tagName === "SELECT") {
        targetEl.blur();
        scheduleReturnToSearch();
      }
    };

    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (hasBlockingModalOpen()) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const targetEl = e.target as HTMLElement | null;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch(true);
        return;
      }

      if (
        (isTextEditable(activeEl) && activeEl !== searchInputRef) ||
        (isTextEditable(targetEl) && targetEl !== searchInputRef)
      ) {
        return;
      }

      if (activeEl === searchInputRef) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "/") {
        e.preventDefault();
        focusSearch(true);
        return;
      }

      if (e.key === "Escape") {
        if (document.querySelector("[role='menu']")) return;
        if (activeEl?.tagName === "SELECT") {
          activeEl.blur();
          focusSearch(false);
          return;
        }
        if (inputText() || portalState.filters.search) {
          e.preventDefault();
          clearSearchImmediately();
          focusSearch(false);
        }
        return;
      }

      if (e.key === "Backspace" && inputText().length > 0) {
        e.preventDefault();
        if (replaceOnNextType) {
          clearSearchImmediately();
        } else {
          updateSearch(inputText().slice(0, -1));
        }
        focusSearch(false);
        return;
      }

      if (e.key === " " && inputText().length > 0 && activeEl?.tagName !== "SELECT") {
        e.preventDefault();
        replaceOnNextType = false;
        updateSearch(inputText() + " ");
        focusSearch(false);
        return;
      }

      if (((e.key.length === 1 && !/\s/.test(e.key)) || e.key === "Process") && searchInputRef) {
        if (activeEl?.tagName === "SELECT") {
          activeEl.blur();
        }
        consumeFreshReplace(searchInputRef);
        focusSearch(false);
      }
    };

    window.addEventListener("keydown", onGlobalKeyDown, true);
    document.addEventListener("click", onGlobalClick);
    document.addEventListener("change", onGlobalChange, true);
    onCleanup(() => {
      if (pendingFocusRaf) cancelAnimationFrame(pendingFocusRaf);
      if (debounceTimer) commitSearchNow(inputText());
      window.removeEventListener("keydown", onGlobalKeyDown, true);
      document.removeEventListener("click", onGlobalClick);
      document.removeEventListener("change", onGlobalChange, true);
    });
  });

  const handleInputBeforeInput = (e: InputEvent & { currentTarget: HTMLInputElement }) => {
    if (!replaceOnNextType || inputText().length === 0) return;
    const inputType = e.inputType || "";
    if (inputType.startsWith("insert")) {
      consumeFreshReplace(e.currentTarget);
    } else if (inputType.startsWith("delete")) {
      e.preventDefault();
      clearSearchImmediately();
    }
  };

  const handleInputKeyDown = (e: KeyboardEvent & { currentTarget: HTMLInputElement }) => {
    if (e.key === "Enter") {
      replaceOnNextType = false;
      commitSearchNow(e.currentTarget.value);
      return;
    }
    if (e.key === "Escape" && (inputText() || portalState.filters.search)) {
      e.preventDefault();
      clearSearchImmediately();
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      replaceOnNextType = false;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (
      (e.key === "Backspace" || e.key === "Delete") &&
      replaceOnNextType &&
      inputText().length > 0
    ) {
      e.preventDefault();
      clearSearchImmediately();
      return;
    }
    if ((e.key.length === 1 && !/\s/.test(e.key)) || e.key === "Process") {
      consumeFreshReplace(e.currentTarget);
    }
  };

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
          value={inputText()}
          onInput={(e) => updateSearch(e.currentTarget.value)}
          onPaste={(e) => {
            consumeFreshReplace(e.currentTarget);
          }}
          onCompositionStart={(e) => {
            consumeFreshReplace(e.currentTarget);
          }}
          onCompositionEnd={(e) => {
            if (e.currentTarget.value !== inputText()) {
              updateSearch(e.currentTarget.value, true);
            } else if (e.currentTarget.value === "" && lastCommittedSearch !== "") {
              commitSearchNow("");
            }
          }}
          onBeforeInput={handleInputBeforeInput}
          onKeyDown={handleInputKeyDown}
          placeholder="लाभुक खोजें: नाम, पिता/पति, BH ID, जॉब कार्ड, गाँव, पंचायत, मोबाइल, आधार या रिमार्क्स..."
          class="h-10 w-full rounded-xl border-2 border-emerald-500/85 bg-white pl-9 pr-11 text-xs font-extrabold text-stone-900 placeholder:font-semibold placeholder:text-stone-400 shadow-2xs transition hover:border-emerald-600 focus:border-emerald-700 focus:ring-3 focus:ring-emerald-600/20 focus:outline-none"
        />
        <Show
          when={inputText()}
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
            data-search-clear="true"
            aria-label="खोज साफ करें"
            onClick={() => {
              clearSearchImmediately();
              focusSearch(false);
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

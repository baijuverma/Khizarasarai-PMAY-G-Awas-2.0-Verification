import { Show, type JSX } from "solid-js";
import { ChevronLeft, ChevronRight } from "lucide-solid";

export interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar(props: PaginationBarProps): JSX.Element {
  const totalPages = () => Math.max(1, Math.ceil(props.totalItems / props.pageSize));

  return (
    <Show when={totalPages() > 1}>
      <div class="flex items-center gap-1.5 text-xs">
        <button
          type="button"
          disabled={props.currentPage <= 1}
          onClick={() => props.onPageChange(props.currentPage - 1)}
          class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft size={14} class="shrink-0" aria-hidden="true" />
          <span>पिछला</span>
        </button>
        <span class="tabular-metrics px-2 text-xs font-extrabold text-stone-700">
          पेज {props.currentPage} / {totalPages()}
        </span>
        <button
          type="button"
          disabled={props.currentPage >= totalPages()}
          onClick={() => props.onPageChange(props.currentPage + 1)}
          class="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>अगला</span>
          <ChevronRight size={14} class="shrink-0" aria-hidden="true" />
        </button>
      </div>
    </Show>
  );
}

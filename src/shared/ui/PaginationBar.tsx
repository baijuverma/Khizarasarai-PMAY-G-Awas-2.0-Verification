import { Show, type JSX } from "solid-js";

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
          class="min-h-8 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ← पिछला
        </button>
        <span class="tabular-metrics px-2 text-xs font-extrabold text-stone-700">
          पेज {props.currentPage} / {totalPages()}
        </span>
        <button
          type="button"
          disabled={props.currentPage >= totalPages()}
          onClick={() => props.onPageChange(props.currentPage + 1)}
          class="min-h-8 cursor-pointer rounded-xl border border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          अगला →
        </button>
      </div>
    </Show>
  );
}

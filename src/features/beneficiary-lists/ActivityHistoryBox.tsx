import { For, Show, createMemo, type JSX } from "solid-js";
import { History } from "lucide-solid";
import {
  getDataFillSummary,
  getDisplayActivityHistory,
  type BeneficiaryRecord,
} from "@shared/lib";

export interface ActivityHistoryBoxProps {
  record: BeneficiaryRecord;
}

export function ActivityHistoryBox(props: ActivityHistoryBoxProps): JSX.Element {
  const entries = createMemo(() => getDisplayActivityHistory(props.record));
  const dataFill = createMemo(() => getDataFillSummary(props.record, entries()));

  return (
    <Show when={entries().length > 0}>
      <details class="mt-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-[11px] text-stone-800">
        <summary class="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 font-extrabold text-stone-700">
          <span class="inline-flex items-center gap-1.5">
            <History size={12} class="shrink-0 text-stone-600" aria-hidden="true" />
            <span class="tabular-metrics">कार्य इतिहास ({entries().length})</span>
          </span>
          <Show when={dataFill()}>
            {(fill) => (
              <span class="inline-flex min-w-0 flex-wrap items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                <span>डेटा फिल:</span>
                <strong class="font-extrabold">{fill().by}</strong>
                <span class="tabular-metrics text-emerald-700">({fill().at})</span>
              </span>
            )}
          </Show>
        </summary>
        <div class="mt-1.5 space-y-1 border-t border-stone-200/80 pt-1.5">
          <For each={[...entries()].reverse()}>
            {(l) => (
              <div class="min-w-0 break-words leading-relaxed">
                • <strong>{l.action}</strong> —{" "}
                <span class="font-bold text-stone-900">{l.by}</span>{" "}
                <span class="tabular-metrics text-stone-500">({l.at})</span>
              </div>
            )}
          </For>
        </div>
      </details>
    </Show>
  );
}

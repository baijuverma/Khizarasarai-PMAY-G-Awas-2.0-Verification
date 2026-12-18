import { For, Show, type JSX } from "solid-js";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-solid";
import { toasts, triggerActiveUndo, type ToastType } from "@shared/lib";

const TONE_MAP: Record<string, string> = {
  success: "border-emerald-300 bg-emerald-900 text-white",
  warn: "border-amber-300 bg-amber-900 text-white",
  error: "border-rose-300 bg-rose-900 text-white",
  info: "border-sky-300 bg-sky-900 text-white",
};

const cleanToastMessage = (msg: string): string =>
  msg.replace(/^[\p{Extended_Pictographic}\u2600-\u27BF\u2190-\u21FF\uFE0F\u200D]+\s*/u, "");

const renderToastIcon = (type: ToastType): JSX.Element => {
  if (type === "warn") {
    return <TriangleAlert size={16} class="shrink-0 text-amber-300" aria-hidden="true" />;
  }
  if (type === "error") {
    return <CircleAlert size={16} class="shrink-0 text-rose-300" aria-hidden="true" />;
  }
  if (type === "info") {
    return <Info size={16} class="shrink-0 text-sky-300" aria-hidden="true" />;
  }
  return <CircleCheck size={16} class="shrink-0 text-emerald-300" aria-hidden="true" />;
};

export function ToastContainer(): JSX.Element {
  return (
    <div
      id="toast-container"
      class="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-w-sm flex-col gap-2 print:hidden"
    >
      <For each={toasts()}>
        {(item) => (
          <div
            class={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-extrabold shadow-xl transition-all duration-300 ${TONE_MAP[item.type] ?? TONE_MAP.success}`}
          >
            {renderToastIcon(item.type)}
            <span class="min-w-0 flex-1">{cleanToastMessage(item.message)}</span>
            <Show when={item.allowUndo}>
              <button
                type="button"
                onClick={triggerActiveUndo}
                class="shrink-0 cursor-pointer rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-stone-950 hover:bg-amber-300"
              >
                Undo
              </button>
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

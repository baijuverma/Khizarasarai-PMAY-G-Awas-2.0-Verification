import { Match, Show, Switch, type JSX } from "solid-js";

export interface DataStateViewProps {
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  isEmpty: boolean;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: JSX.Element;
  onRetry?: () => void;
  skeleton: JSX.Element;
  children: JSX.Element;
}

export function DataStateView(props: DataStateViewProps): JSX.Element {
  return (
    <div class="min-w-0 w-full">
      <Switch fallback={props.children}>
        <Match when={props.isLoading}>
          <div aria-busy="true" aria-live="polite" class="min-w-0 w-full">
            {props.skeleton}
          </div>
        </Match>

        <Match when={props.isError}>
          <div
            role="alert"
            class="min-w-0 rounded-lg border border-red-300 bg-red-50/70 p-4 text-red-900"
          >
            <p class="min-w-0 truncate text-sm font-medium">
              {props.errorMessage ?? "Unable to load data right now."}
            </p>
            <Show when={props.onRetry}>
              <button
                type="button"
                onClick={() => props.onRetry?.()}
                class="mt-3 inline-flex min-h-11 items-center justify-center rounded-md border border-red-400 bg-white px-3.5 py-2 text-sm font-medium text-red-900 transition-colors hover:bg-red-100"
              >
                Retry
              </button>
            </Show>
          </div>
        </Match>

        <Match when={props.isEmpty}>
          <div class="min-w-0 rounded-lg border border-dashed border-neutral-300 p-6 text-center">
            <p class="min-w-0 truncate text-sm font-medium text-neutral-800">
              {props.emptyTitle}
            </p>
            <Show when={props.emptyDescription}>
              <p class="mt-1 line-clamp-2 text-xs text-neutral-600">
                {props.emptyDescription}
              </p>
            </Show>
            <Show when={props.emptyAction}>
              <div class="mt-3 flex justify-center">{props.emptyAction}</div>
            </Show>
          </div>
        </Match>
      </Switch>
    </div>
  );
}

import { createSignal } from "solid-js";

export type ToastType = "success" | "warn" | "error" | "info";

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  allowUndo: boolean;
}

let nextToastId = 1;
const [toasts, setToasts] = createSignal<ToastItem[]>([]);
const [undoHandler, setUndoHandler] = createSignal<(() => void) | null>(null);

export { toasts };

export function setActiveUndoHandler(fn: (() => void) | null): void {
  setUndoHandler(() => fn);
}

export function triggerActiveUndo(): void {
  const fn = undoHandler();
  if (fn) {
    setUndoHandler(null);
    fn();
  }
}

export function dismissToast(id: number): void {
  setToasts((prev) => prev.filter((t) => t.id !== id));
}

export function showToast(
  message: string,
  type: ToastType = "success",
  allowUndo = false,
): void {
  const id = nextToastId++;
  setToasts((prev) => [...prev.slice(-4), { id, message, type, allowUndo }]);
  const timeoutMs = allowUndo ? 5500 : 3200;
  setTimeout(() => {
    dismissToast(id);
  }, timeoutMs);
}

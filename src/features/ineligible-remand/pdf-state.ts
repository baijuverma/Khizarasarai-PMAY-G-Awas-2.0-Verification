import { createSignal } from "solid-js";

export interface RemandBatchProgress {
  current: number;
  total: number;
}

export const [remandPdfGenerating, setRemandPdfGenerating] = createSignal(false);
export const [remandBatchProgress, setRemandBatchProgress] =
  createSignal<RemandBatchProgress | null>(null);

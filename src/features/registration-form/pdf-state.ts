import { createSignal } from "solid-js";

export interface RegBatchProgress {
  current: number;
  total: number;
}

export const [regPdfGenerating, setRegPdfGenerating] = createSignal(false);
export const [regBatchProgress, setRegBatchProgress] = createSignal<RegBatchProgress | null>(null);
export const [includeSahayakSig, setIncludeSahayakSig] = createSignal(false);
export const [includeBdoSig, setIncludeBdoSig] = createSignal(false);

import type { TypstCompiler } from "@myriaddreamin/typst.ts";

const BASE_PREFIX = (() => {
  const raw = import.meta.env.BASE_URL || "/";
  return raw.endsWith("/") ? raw : `${raw}/`;
})();

const textEncoder = new TextEncoder();

let compilerPromise: Promise<TypstCompiler> | null = null;
let cachedFontBuffers: [Uint8Array, Uint8Array] | null = null;

/** Resolves an asset path in public/ relative to Vite BASE_URL (subpath-safe, zero CDN). */
export function resolveBaseAssetUrl(relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, "");
  const joined = `${BASE_PREFIX}${cleanRel}`;
  if (typeof window !== "undefined") {
    return new URL(joined, window.location.href).href;
  }
  return joined;
}

async function fetchLocalBinary(relativePath: string): Promise<Uint8Array> {
  const res = await fetch(resolveBaseAssetUrl(relativePath));
  if (!res.ok) {
    throw new Error(`Missing local Typst asset: ${relativePath} (HTTP ${res.status})`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

/** Yields one animation frame so loading UI and toasts paint before WASM compilation. */
export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => window.setTimeout(resolve, 0));
    } else {
      window.setTimeout(resolve, 0);
    }
  });
}

/** Initializes and caches the shared Typst WASM compiler singleton and Devanagari .ttf fonts. */
export function getTypstCompiler(): Promise<TypstCompiler> {
  if (!compilerPromise) {
    compilerPromise = (async () => {
      const wasmUrl = resolveBaseAssetUrl("wasm/typst_ts_web_compiler_bg.wasm");
      const [{ createTypstCompiler, loadFonts }, regFont, boldFont] = await Promise.all([
        import("@myriaddreamin/typst.ts"),
        cachedFontBuffers
          ? Promise.resolve(cachedFontBuffers[0])
          : fetchLocalBinary("fonts/NotoSansDevanagari-Regular.ttf"),
        cachedFontBuffers
          ? Promise.resolve(cachedFontBuffers[1])
          : fetchLocalBinary("fonts/NotoSansDevanagari-Bold.ttf"),
      ]);

      cachedFontBuffers = [regFont, boldFont];

      const compiler = createTypstCompiler();
      await compiler.init({
        getModule: () => wasmUrl,
        beforeBuild: [loadFonts([regFont, boldFont], { assets: false })],
      });
      return compiler;
    })().catch((err) => {
      compilerPromise = null;
      throw err;
    });
  }
  return compilerPromise;
}

export interface CompileTypstPdfOptions {
  dataJson?: unknown;
  shadowFiles?: Record<string, Uint8Array | string>;
}

/** Compiles Typst markup with optional virtual /data.json and shadow assets into PDF bytes. */
export async function compileTypstPdf(
  source: string,
  opts?: CompileTypstPdfOptions,
): Promise<Uint8Array> {
  const compiler = await getTypstCompiler();
  await compiler.reset();
  compiler.resetShadow();

  if (opts?.shadowFiles) {
    for (const [shadowPath, payload] of Object.entries(opts.shadowFiles)) {
      const bytes = typeof payload === "string" ? textEncoder.encode(payload) : payload;
      compiler.mapShadow(shadowPath, bytes);
    }
  }
  if (opts?.dataJson !== undefined) {
    compiler.mapShadow("/data.json", textEncoder.encode(JSON.stringify(opts.dataJson)));
  }

  compiler.addSource("/main.typ", source);
  const compiled = await compiler.compile({
    mainFilePath: "/main.typ",
    format: 1,
  });

  if (!compiled.result || compiled.result.byteLength === 0) {
    const diagText = compiled.diagnostics
      ? JSON.stringify(compiled.diagnostics)
      : "No binary PDF output";
    throw new Error(`Typst compile failed: ${diagText}`);
  }
  return compiled.result;
}

/** Triggers a browser download for compiled PDF bytes with delayed object URL cleanup. */
export function downloadPdfBytes(bytes: Uint8Array, fileName: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

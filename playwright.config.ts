import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const cwd = process.cwd();
const hasWranglerCfg =
  fs.existsSync(path.join(cwd, "wrangler.jsonc")) ||
  fs.existsSync(path.join(cwd, "wrangler.toml"));
const hasFunctionsDir = fs.existsSync(path.join(cwd, "functions"));

function detectWranglerCmd(): string | null {
  if (
    fs.existsSync(path.join(cwd, "node_modules/.bin/wrangler")) ||
    fs.existsSync(path.join(cwd, "node_modules/.bin/wrangler.cmd"))
  ) {
    return "pnpm exec wrangler";
  }
  try {
    execSync("wrangler --version", { stdio: "ignore" });
    return "wrangler";
  } catch {
    return null;
  }
}

// Dual-Stack Auto-Server:
// - Cloudflare Pages + Functions + D1/KV/R2 -> `wrangler pages dev dist` (local Miniflare D1/KV/R2 bindings)
// - Firebase (Spark/Blaze) / GitHub Pages / Static SPA -> `pnpm preview`
const wranglerCmd = hasWranglerCfg && hasFunctionsDir ? detectWranglerCmd() : null;
const useCloudflarePagesDev = Boolean(wranglerCmd);
const webServerCommand = useCloudflarePagesDev
  ? `${wranglerCmd} pages dev dist --ip 127.0.0.1 --port 4173`
  : "pnpm preview --host 127.0.0.1 --port 4173";

const authStatePath = path.join(cwd, "tests/.auth/state.json");
const hasAuthState = fs.existsSync(authStatePath);

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: process.env.CI ? 4 : "50%",
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    channel: process.env.CI ? undefined : "msedge", // 0 MB download on local Windows; standard Chromium on Linux CI
    ...(hasAuthState ? { storageState: authStatePath } : {}),
  },
  webServer: {
    command: webServerCommand,
    url: "http://127.0.0.1:4173",
    timeout: 60_000,
    reuseExistingServer: !process.env.CI,
  },
});

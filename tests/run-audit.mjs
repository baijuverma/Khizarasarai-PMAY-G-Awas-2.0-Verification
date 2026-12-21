// FreeWeb Serverless v14 - Zero-Dep Cross-Platform Dual-Stack, Domain-Monorepo & Auto-Sharded Audit Runner
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const mode = (process.argv[2] || process.env.AUDIT_SCOPE || "diff").toLowerCase();
const cwd = process.cwd();
const isMonorepo =
  fs.existsSync(path.join(cwd, "pnpm-workspace.yaml")) && fs.existsSync(path.join(cwd, "apps/web"));
const distPath = isMonorepo ? path.join(cwd, "apps/web/dist") : path.join(cwd, "dist");

function detectWranglerCmd() {
  const localWin = path.join(cwd, "node_modules/.bin/wrangler.cmd");
  const localNix = path.join(cwd, "node_modules/.bin/wrangler");
  if (fs.existsSync(localWin) || fs.existsSync(localNix)) return "pnpm exec wrangler";
  try {
    execSync("wrangler --version", { stdio: "ignore" });
    return "wrangler";
  } catch {
    return null;
  }
}

function extractFirstD1DbName() {
  for (const cfgFile of ["wrangler.jsonc", "wrangler.toml"]) {
    const full = path.join(cwd, cfgFile);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, "utf8");
    const m = raw.match(/database_name["']?\s*[:=]\s*["']([^"']+)["']/);
    if (m && m[1]) return m[1];
  }
  return null;
}

if (!fs.existsSync(distPath)) {
  console.log("[UI-Audit] dist missing -> running build first...");
  execSync("pnpm run build", {
    stdio: "inherit",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=4096" },
  });
}

const hasFunctions = fs.existsSync(path.join(cwd, "functions"));
const migrationsDir = path.join(cwd, "migrations");
const hasSqlMigrations =
  fs.existsSync(migrationsDir) && fs.readdirSync(migrationsDir).some((f) => f.endsWith(".sql"));

const wranglerCmd = hasFunctions && hasSqlMigrations ? detectWranglerCmd() : null;
if (wranglerCmd) {
  const dbName = extractFirstD1DbName();
  if (dbName) {
    try {
      console.log(`[UI-Audit] Syncing local Cloudflare D1 migrations (${dbName})...`);
      execSync(`${wranglerCmd} d1 migrations apply ${dbName} --local`, {
        stdio: "ignore",
        env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
      });
    } catch {
      // Non-fatal
    }
  }
}

const cliArgs = process.argv.slice(3).filter((arg) => arg !== "--");
const hasCliShard = cliArgs.some((arg) => arg === "--shard" || arg.startsWith("--shard="));
if (!hasCliShard && process.env.PLAYWRIGHT_SHARD) {
  cliArgs.push(`--shard=${process.env.PLAYWRIGHT_SHARD}`);
}

const cmd = ["pnpm exec playwright test tests/ui-audit.spec.ts", ...cliArgs].join(" ").trim();
execSync(cmd, {
  stdio: "inherit",
  env: { ...process.env, AUDIT_SCOPE: mode },
});

// FreeWeb Serverless v14 - 3-Tier Domain-Driven Monorepo & Single-App Auto-Discovery Resolver
// Features: Zero-Manual Registry Slug Discovery (*-registry.ts + defs/<slug>.ts) + Transitive Shared-Pkg Mapping + Auto-Sharding Planner
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CWD = process.cwd();

// Tier 1 Golden Smoke Routes - STRICT CAP: max 10 revenue-critical routes
export const CORE_ROUTES = ["/"];

// Database-backed [id] dynamic route samples (e.g., "/invoice/[id]": "/invoice/demo-001")
// Note: Config-driven registry slugs (e.g., /reports/[reportSlug] via *-registry.ts) are AUTO-DISCOVERED with zero manual edits!
export const DYNAMIC_ROUTE_SAMPLES = {};

const IGNORED_FILE_PATTERN = /(\[\.\.\..*\]|_components|__tests__|\.test\.|\.spec\.)/;

function getPagesDir() {
  const monorepoPages = path.join(CWD, "apps/web/src/pages");
  if (fs.existsSync(monorepoPages)) return monorepoPages;
  return path.join(CWD, "src/pages");
}

function walkFiles(dir, extRe) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "dist-types" ||
      entry.name === ".turbo"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extRe));
    } else if (entry.isFile() && extRe.test(entry.name) && !IGNORED_FILE_PATTERN.test(full)) {
      results.push(full);
    }
  }
  return results;
}

function walkTsxFiles(dir) {
  return walkFiles(dir, /\.(tsx|jsx)$/);
}

function normalizeBasePath(raw) {
  const cleaned =
    "/" +
    String(raw || "")
      .trim()
      .replace(/^\/+|\/+$/g, "");
  return cleaned === "/" ? "" : cleaned;
}

// Automatically scans *-registry.ts files across packages/domains/*/src and src/ to discover
// Hub + Slug routes (e.g., /reports + /reports/item-sales, /reports/gst-summary) with ZERO manual maintenance.
function scanRegistryIndex() {
  const scanRoots = [path.join(CWD, "packages/domains"), path.join(CWD, "src")];
  const entries = []; // { registryFile, registryDir, basePath, slugs: string[] }

  for (const root of scanRoots) {
    if (!fs.existsSync(root)) continue;
    for (const absFile of walkFiles(root, /-registry\.tsx?$/)) {
      const code = fs.readFileSync(absFile, "utf8");
      const baseMatch = code.match(/REGISTRY_BASE_PATH\s*=\s*["']([^"']+)["']/);
      if (!baseMatch) continue;

      const basePath = normalizeBasePath(baseMatch[1]);
      if (!basePath) continue;

      const slugs = new Set();
      const slugRe = /\bslug\s*:\s*["']([a-z0-9][a-z0-9-]*)["']/g;
      let m;
      while ((m = slugRe.exec(code)) !== null) {
        slugs.add(m[1]);
      }

      // Also pick up any defs/<slug>.ts(x) sibling files automatically
      const registryDir = path.dirname(absFile);
      const defsDir = path.join(registryDir, "defs");
      if (fs.existsSync(defsDir)) {
        for (const defFile of fs.readdirSync(defsDir)) {
          const dm = defFile.match(/^([a-z0-9][a-z0-9-]*)\.tsx?$/);
          if (dm && dm[1] !== "index") slugs.add(dm[1]);
        }
      }

      entries.push({
        registryFile: path.relative(CWD, absFile).replace(/\\/g, "/"),
        registryDir: path.relative(CWD, registryDir).replace(/\\/g, "/"),
        basePath,
        slugs: [...slugs].sort(),
      });
    }
  }
  return entries;
}

export function discoverRegistryRoutes() {
  const routes = new Set();
  for (const reg of scanRegistryIndex()) {
    routes.add(reg.basePath);
    for (const slug of reg.slugs) {
      routes.add(`${reg.basePath}/${slug}`);
    }
  }
  return [...routes].sort();
}

function filePathToRoutes(pagesDir, absFile) {
  const rel = path.relative(pagesDir, absFile).replace(/\\/g, "/");
  let route = "/" + rel.replace(/\.(tsx|jsx)$/, "");
  route = route.replace(/\/index$/i, "") || "/";

  if (/\[.+?\]/.test(route)) {
    const sample = DYNAMIC_ROUTE_SAMPLES[route];
    if (!sample) return [];
    return Array.isArray(sample) ? sample.filter(Boolean) : [sample];
  }
  return [route];
}

export function discoverAllRoutes() {
  const pagesDir = getPagesDir();
  const routes = new Set(CORE_ROUTES);
  for (const file of walkTsxFiles(pagesDir)) {
    for (const r of filePathToRoutes(pagesDir, file)) {
      routes.add(r);
    }
  }
  for (const r of discoverRegistryRoutes()) {
    routes.add(r);
  }
  return [...routes].sort();
}

export function discoverChangedRoutes() {
  const pagesDir = getPagesDir();
  const routes = new Set(CORE_ROUTES);
  let changedFiles = [];

  try {
    const unstaged = execSync("git diff --name-only HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const staged = execSync("git diff --cached --name-only", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const untracked = execSync("git ls-files --others --exclude-standard", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    changedFiles = [
      ...unstaged.split(/\r?\n/),
      ...staged.split(/\r?\n/),
      ...untracked.split(/\r?\n/),
    ]
      .map((s) => s.trim().replace(/\\/g, "/"))
      .filter(Boolean);
  } catch {
    return [...routes];
  }

  for (const rel of changedFiles) {
    if (/(^|\/)src\/pages\/.*\.(tsx|jsx)$/.test(rel)) {
      const abs = path.resolve(CWD, rel);
      if (abs.startsWith(pagesDir)) {
        for (const r of filePathToRoutes(pagesDir, abs)) routes.add(r);
      }
    }
  }

  // Zero-Manual Registry Diff Mapping:
  // - Editing `defs/<slug>.ts` tests ONLY `<basePath>/<slug>` + `<basePath>` (Hub) in Tier-1!
  // - Editing `*-registry.ts` or the runner engine itself tests `<basePath>` (Hub) + up to 3 sample slugs.
  const registryIndex = scanRegistryIndex();
  for (const reg of registryIndex) {
    const dirPrefix = reg.registryDir + "/";
    const touchedInReg = changedFiles.filter(
      (f) => f === reg.registryFile || f.startsWith(dirPrefix),
    );
    if (touchedInReg.length === 0) continue;

    routes.add(reg.basePath);
    let matchedSpecificDef = false;
    for (const f of touchedInReg) {
      const defMatch = f.match(/\/defs\/([a-z0-9][a-z0-9-]*)\.tsx?$/);
      if (defMatch && defMatch[1] !== "index") {
        routes.add(`${reg.basePath}/${defMatch[1]}`);
        matchedSpecificDef = true;
      }
    }
    if (!matchedSpecificDef) {
      for (const slug of reg.slugs.slice(0, 3)) {
        routes.add(`${reg.basePath}/${slug}`);
      }
    }
  }

  const touchedDomains = new Set();
  const touchedSlices = new Set();
  const touchedSharedPkgs = new Set();
  let sharedPkgTouched = false;

  for (const rel of changedFiles) {
    const domainMatch = rel.match(/^packages\/domains\/([^/]+)\//);
    if (domainMatch) {
      touchedDomains.add(domainMatch[1]);
    } else {
      const sharedMatch = rel.match(/^packages\/([^/]+)\//);
      if (sharedMatch && sharedMatch[1] !== "domains") {
        sharedPkgTouched = true;
        touchedSharedPkgs.add(`@repo/${sharedMatch[1]}`);
      }
    }

    if (/^(?:apps\/web\/)?src\/shared\//.test(rel)) {
      sharedPkgTouched = true;
    }

    const featMatch = rel.match(/\/src\/features\/([^/]+)\//);
    if (featMatch) touchedSlices.add(featMatch[1]);

    const fnMatch = rel.match(/^functions\/api\/([^/]+)(?:\/|\.ts$|\.js$)/);
    if (fnMatch) touchedSlices.add(fnMatch[1].replace(/\.(ts|js)$/, ""));
  }

  // Transitive mapping: if @repo/ui, @repo/contracts, etc. changed, find all domains importing them
  if (touchedSharedPkgs.size > 0) {
    const domainsRoot = path.join(CWD, "packages/domains");
    if (fs.existsSync(domainsRoot)) {
      for (const entry of fs.readdirSync(domainsRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const domSrc = path.join(domainsRoot, entry.name, "src");
        for (const srcFile of walkFiles(domSrc, /\.(ts|tsx|js|jsx)$/)) {
          const code = fs.readFileSync(srcFile, "utf8");
          for (const pkgName of touchedSharedPkgs) {
            if (code.includes(pkgName)) {
              touchedDomains.add(entry.name);
              break;
            }
          }
          if (touchedDomains.has(entry.name)) break;
        }
      }
    }
  }

  const allPageFiles = walkTsxFiles(pagesDir);
  if (touchedDomains.size > 0 || touchedSlices.size > 0 || sharedPkgTouched) {
    const addedPerDomain = new Map();
    for (const pageFile of allPageFiles) {
      const content = fs.readFileSync(pageFile, "utf8");
      const pageRoutes = filePathToRoutes(pagesDir, pageFile);
      if (pageRoutes.length === 0) continue;

      let matched = false;
      for (const dom of touchedDomains) {
        if (content.includes(`@domain/${dom}`) || pageRoutes.some((r) => r.includes(`/${dom}`))) {
          const directlyTouched = changedFiles.some((f) =>
            f.startsWith(`packages/domains/${dom}/`),
          );
          const count = addedPerDomain.get(dom) ?? 0;
          if (directlyTouched || count < 2) {
            for (const r of pageRoutes) routes.add(r);
            addedPerDomain.set(dom, count + 1);
            matched = true;
          }
        }
      }
      if (matched) continue;

      for (const pkgName of touchedSharedPkgs) {
        if (content.includes(pkgName)) {
          for (const r of pageRoutes) routes.add(r);
          matched = true;
          break;
        }
      }
      if (matched) continue;

      for (const slice of touchedSlices) {
        if (
          content.includes(`@features/${slice}`) ||
          content.includes(`/features/${slice}`) ||
          content.includes(`/api/${slice}`) ||
          pageRoutes.some((r) => r.includes(`/${slice}`))
        ) {
          for (const r of pageRoutes) routes.add(r);
        }
      }
    }
  }

  return [...routes].sort();
}

export function detectServerlessStack() {
  const hasMonorepo =
    fs.existsSync(path.join(CWD, "pnpm-workspace.yaml")) &&
    fs.existsSync(path.join(CWD, "apps/web"));
  const hasWranglerCfg =
    fs.existsSync(path.join(CWD, "wrangler.jsonc")) ||
    fs.existsSync(path.join(CWD, "wrangler.toml"));
  const hasFunctionsDir = fs.existsSync(path.join(CWD, "functions"));
  const hasFirebaseCfg =
    fs.existsSync(path.join(CWD, "firestore.rules")) ||
    fs.existsSync(path.join(CWD, "src/shared/db/firebase.ts")) ||
    fs.existsSync(path.join(CWD, "packages/db-client/src/firebase.ts"));

  const topo = hasMonorepo ? "domain-monorepo+" : "";
  if (hasWranglerCfg && hasFunctionsDir) return `${topo}cloudflare-pages-d1`;
  if (hasFirebaseCfg) return `${topo}firebase-static`;
  return `${topo}static-spa`;
}

// Dynamic Auto-Sharding Policy (Zero-Waste on Small Repos, Auto-Parallel on 400-5,000+ Master Pages):
//   1 - 400 routes   -> 1 shard (inline inside main CI job; 0 extra runner, 0 wasted free minutes)
//   401 - 800 routes -> 2 parallel shards
//   801 - 1600 routes -> 4 parallel shards
//   1601+ routes     -> 8 parallel shards
export function computeShardPlan() {
  const routeCount = discoverAllRoutes().length;
  let shardTotal = 1;
  if (routeCount > 1600) {
    shardTotal = 8;
  } else if (routeCount > 800) {
    shardTotal = 4;
  } else if (routeCount > 400) {
    shardTotal = 2;
  }
  const matrix = Array.from({ length: shardTotal }, (_, i) => i + 1);
  return {
    routeCount,
    shardTotal,
    runSharded: shardTotal > 1,
    matrix,
  };
}

export function resolveAuditRoutes() {
  if (CORE_ROUTES.length > 10) {
    throw new Error(
      `CORE_ROUTES has ${CORE_ROUTES.length} routes (max allowed = 10). Keep only revenue-critical pages in CORE_ROUTES; all pages & registry slugs are auto-discovered in AUDIT_SCOPE=all.`,
    );
  }
  const scope = (process.env.AUDIT_SCOPE ?? "diff").toLowerCase();
  const stack = detectServerlessStack();
  if (scope === "all") {
    return { mode: "ALL", stack, routes: discoverAllRoutes() };
  }
  return { mode: "DIFF+CORE", stack, routes: discoverChangedRoutes() };
}

// CLI mode for GitHub Actions Dynamic Auto-Sharding: node tests/audit-routes.mjs --shard-plan [--github-output]
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain && process.argv.includes("--shard-plan")) {
  const plan = computeShardPlan();
  if (process.argv.includes("--github-output") && process.env.GITHUB_OUTPUT) {
    const lines =
      [
        `route_count=${plan.routeCount}`,
        `shard_total=${plan.shardTotal}`,
        `run_sharded=${plan.runSharded ? "true" : "false"}`,
        `shard_matrix=${JSON.stringify(plan.matrix)}`,
      ].join("\n") + "\n";
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines, "utf8");
  }
  console.log(JSON.stringify(plan));
}

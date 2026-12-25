// FreeWeb Serverless v14 — Cross-Platform 8 GB RAM Safe (4096 MB Cap) & Solo-Main-Safe Turborepo Affected Runner
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CWD = process.cwd();
const mode = (process.argv[2] || "pre-commit").toLowerCase();
const isMonorepo =
  fs.existsSync(path.join(CWD, "pnpm-workspace.yaml")) &&
  fs.existsSync(path.join(CWD, "turbo.json")) &&
  (fs.existsSync(path.join(CWD, "apps")) || fs.existsSync(path.join(CWD, "packages")));

// Cross-platform 8 GB RAM safety cap (works identically on Windows CMD, PowerShell, Git Bash & Linux CI)
const existingNodeOpts = process.env.NODE_OPTIONS || "";
const safeNodeOpts = existingNodeOpts.includes("max-old-space-size")
  ? existingNodeOpts
  : `${existingNodeOpts} --max-old-space-size=4096`.trim();
const env = { ...process.env, NODE_OPTIONS: safeNodeOpts };

function run(cmd) {
  execSync(cmd, { stdio: "inherit", env, cwd: CWD });
}

function readGitLines(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], cwd: CWD })
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/\\/g, "/"))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function listWorkspacePackages() {
  const pkgs = [];
  for (const base of ["apps", "packages", "packages/domains"]) {
    const absBase = path.join(CWD, base);
    if (!fs.existsSync(absBase)) continue;
    for (const entry of fs.readdirSync(absBase, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (base === "packages" && entry.name === "domains") continue;
      const pkgJsonPath = path.join(absBase, entry.name, "package.json");
      if (!fs.existsSync(pkgJsonPath)) continue;
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
        if (pkg.name) {
          pkgs.push({
            name: pkg.name,
            relDir: `${base}/${entry.name}`,
          });
        }
      } catch {
        // ignore invalid package.json
      }
    }
  }
  return pkgs;
}

function mapFilesToPackages(changedFiles) {
  const allPkgs = listWorkspacePackages();
  const matched = new Set();
  let rootConfigTouched = false;

  for (const f of changedFiles) {
    if (
      f === "tsconfig.base.json" ||
      f === "tsconfig.json" ||
      f === "turbo.json" ||
      f === "pnpm-workspace.yaml" ||
      f === "package.json" ||
      f.startsWith("public/")
    ) {
      rootConfigTouched = true;
      continue;
    }
    for (const pkg of allPkgs) {
      if (f === pkg.relDir || f.startsWith(`${pkg.relDir}/`)) {
        matched.add(pkg.name);
      }
    }
  }

  return { matched: [...matched], rootConfigTouched, allPkgs };
}

function hasWorkerTsConfig() {
  return fs.existsSync(path.join(CWD, "worker/tsconfig.json"));
}

function runWorkerTypecheck(changedFiles = null, force = false) {
  if (!hasWorkerTsConfig()) return;
  const shouldRun =
    force ||
    !Array.isArray(changedFiles) ||
    changedFiles.some(
      (f) =>
        f.startsWith("worker/") ||
        f === "tsconfig.base.json" ||
        f === "tsconfig.json" ||
        f === "package.json" ||
        f.startsWith("packages/contracts/"),
    );
  if (shouldRun) {
    run("pnpm exec tsc --noEmit -p worker/tsconfig.json");
  }
}

function getPushChangedFiles() {
  const upstream = readGitLines("git rev-parse --abbrev-ref --symbolic-full-name @{u}")[0];
  if (upstream) {
    const files = readGitLines(`git diff --name-only ${upstream}...HEAD`);
    if (files.length > 0) return files;
  }
  return readGitLines("git diff --name-only HEAD~1..HEAD");
}

if (mode === "typecheck-all") {
  if (fs.existsSync(path.join(CWD, "tsconfig.json"))) {
    const tsRaw = fs.readFileSync(path.join(CWD, "tsconfig.json"), "utf8");
    if (tsRaw.includes('"references"')) {
      run("pnpm exec tsc -b --incremental");
      if (!tsRaw.includes('"./worker"') && !tsRaw.includes('"worker"')) {
        runWorkerTypecheck(null, true);
      }
      process.exit(0);
    }
  }
  if (isMonorepo) {
    run("pnpm exec turbo run typecheck");
  } else {
    run("pnpm exec tsc --noEmit");
  }
  runWorkerTypecheck(null, true);
  process.exit(0);
}

if (!isMonorepo) {
  if (mode === "pre-commit") {
    const stagedFiles = readGitLines("git diff --cached --name-only");
    run("pnpm exec tsc --noEmit");
    runWorkerTypecheck(stagedFiles.length > 0 ? stagedFiles : null, stagedFiles.length === 0);
  } else if (mode === "build-affected") {
    const changed = getPushChangedFiles();
    run("pnpm run build");
    runWorkerTypecheck(changed.length > 0 ? changed : null, changed.length === 0);
  } else if (mode === "pre-push") {
    const changed = getPushChangedFiles();
    run("pnpm run build");
    runWorkerTypecheck(changed.length > 0 ? changed : null, changed.length === 0);
    if (fs.existsSync(path.join(CWD, "tests/ui-audit.spec.ts"))) {
      run("pnpm run test:ui-audit");
    }
  }
  process.exit(0);
}

if (mode === "pre-commit") {
  const stagedFiles = readGitLines("git diff --cached --name-only");
  const { matched, rootConfigTouched } = mapFilesToPackages(stagedFiles);
  const workerChanged = stagedFiles.some((f) => f.startsWith("worker/"));

  if (rootConfigTouched) {
    run("pnpm exec turbo run typecheck lint:arch");
    runWorkerTypecheck(stagedFiles, true);
  } else if (matched.length > 0) {
    const filters = matched.map((name) => `--filter=...${name}`).join(" ");
    run(`pnpm exec turbo run typecheck lint:arch ${filters}`);
    runWorkerTypecheck(stagedFiles, workerChanged);
  } else if (workerChanged) {
    runWorkerTypecheck(stagedFiles, true);
  } else {
    // Fallback when running manually outside git commit
    run("pnpm exec turbo run typecheck lint:arch --affected");
    runWorkerTypecheck(null, true);
  }
  process.exit(0);
}

if (mode === "build-affected" || mode === "pre-push") {
  const changed = getPushChangedFiles();
  const { matched, rootConfigTouched } = mapFilesToPackages(changed);
  const workerChanged = changed.some((f) => f.startsWith("worker/"));

  if (rootConfigTouched || changed.length === 0) {
    run("pnpm exec turbo run build");
    runWorkerTypecheck(changed, true);
  } else if (matched.length > 0) {
    // Include dependents (...pkg) so @app/web rebuilds cleanly when any @domain/* or @repo/* changes
    const filters = matched.map((name) => `--filter=...${name}`).join(" ");
    run(`pnpm exec turbo run build ${filters}`);
    runWorkerTypecheck(changed, workerChanged);
  } else if (workerChanged) {
    runWorkerTypecheck(changed, true);
  } else {
    run("pnpm exec turbo run build --affected");
    runWorkerTypecheck(changed, false);
  }

  if (mode === "pre-push" && fs.existsSync(path.join(CWD, "tests/ui-audit.spec.ts"))) {
    run("pnpm run test:ui-audit");
  }
  process.exit(0);
}

console.error(`Unknown mode: ${mode}. Use pre-commit | pre-push | build-affected | typecheck-all`);
process.exit(1);

// FreeWeb Serverless v14 — Zero-Dep <50ms Domain-Driven Monorepo & Autonomous FSD Boundary Linter (replaces steiger)
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CWD = process.cwd();
const args = process.argv.slice(2);
const stagedOnly = args.includes("--staged");
const dirFlagIdx = args.indexOf("--dir");
const scopeDir =
  dirFlagIdx >= 0 && args[dirFlagIdx + 1] ? path.resolve(CWD, args[dirFlagIdx + 1]) : CWD;

const BANNED_FOLDERS = new Set([
  "atoms",
  "molecules",
  "organisms",
  "misc",
  "miscellaneous",
  "common",
  "other",
  "others",
  "temp",
  "stuff",
  "old",
]);
const KEBAB_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DYNAMIC_PAGE_RE = /^\[(\.\.\.)?[a-zA-Z0-9_-]+\]$/;
const IMPORT_RE = /(?:from\s+|import\s*\(?\s*)["']([^"']+)["']/g;

function stripCommentsPreserveLines(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}
const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "dist-types",
  ".turbo",
  ".wrangler",
  ".git",
  "playwright-report",
  "test-results",
]);

const errors = [];
const warnings = [];

function toPosix(p) {
  return p.replace(/\\/g, "/");
}

function getStagedFiles() {
  try {
    const out = execSync("git diff --cached --name-only --diff-filter=ACM", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /\.(ts|tsx|js|jsx)$/.test(s))
      .map((s) => path.resolve(CWD, s))
      .filter((p) => fs.existsSync(p));
  } catch {
    return [];
  }
}

function walkSourceFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function checkFileImports(absFile) {
  const rel = toPosix(path.relative(CWD, absFile));
  const isEdgeDir = rel.startsWith("worker/") || rel.startsWith("functions/");
  if (!/(^|\/)src\//.test(rel) && !isEdgeDir) return;

  const content = stripCommentsPreserveLines(fs.readFileSync(absFile, "utf8"));
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    let match;
    IMPORT_RE.lastIndex = 0;
    while ((match = IMPORT_RE.exec(line)) !== null) {
      const spec = match[1];

      // 1. Deep package imports strictly banned everywhere
      if (
        /^@(?:repo|domain)\/[^/]+\/src\//.test(spec) ||
        /(?:\.\.\/)+packages\/(?:domains\/)?[^/]+\/src\//.test(spec)
      ) {
        errors.push(
          `${rel}:${lineNo} -> Deep package import "${spec}" banned! Import via public root barrel (@repo/* or @domain/*) only.`,
        );
      }

      // 2. Packages & domains must NEVER import apps/*
      if (rel.startsWith("packages/") && (/^@app\//.test(spec) || /(?:\.\.\/)+apps\//.test(spec))) {
        errors.push(
          `${rel}:${lineNo} -> Upward import "${spec}" banned! Packages/domains must NEVER import from apps/*.`,
        );
      }

      // 3. Zero cross-domain imports (packages/domains/<A> cannot import @domain/* or sibling domains)
      const domainMatch = rel.match(/^packages\/domains\/([^/]+)\/src\//);
      if (domainMatch) {
        const myDomain = domainMatch[1];
        if (/^@domain\//.test(spec)) {
          errors.push(
            `${rel}:${lineNo} -> Cross-domain import "${spec}" banned inside domain "${myDomain}"! Share via @repo/* or compose in apps/web/src/pages/*.`,
          );
        }
        const relSiblingDomain = spec.match(/^(?:\.\.\/)+domains\/([^/]+)/);
        if (relSiblingDomain && relSiblingDomain[1] !== myDomain) {
          errors.push(
            `${rel}:${lineNo} -> Sibling domain import "${spec}" banned inside domain "${myDomain}"!`,
          );
        }
      }

      // 4. Shared packages (ui, contracts, db-client, pdf-typst) must NEVER import @domain/*
      if (
        /^packages\/(ui|contracts|db-client|pdf-typst)\/src\//.test(rel) &&
        /^@domain\//.test(spec)
      ) {
        errors.push(`${rel}:${lineNo} -> Shared package cannot import domain "${spec}".`);
      }

      // 5. Autonomous Vertical-Slice isolation (zero cross-feature imports)
      const sliceMatch = rel.match(/\/features\/([^/]+)\//);
      if (sliceMatch) {
        const mySlice = sliceMatch[1];
        if (/^@features\//.test(spec) && !new RegExp(`^@features/${mySlice}(?:/|$)`).test(spec)) {
          errors.push(
            `${rel}:${lineNo} -> Cross-feature import "${spec}" inside slice "${mySlice}"! Move shared code to shared/ or @repo/*.`,
          );
        }
        if (/^\.\.\/[^./]/.test(spec) && !spec.startsWith("../../shared/")) {
          // Check if relative import climbs out of features/<mySlice> into a sibling slice
          const resolved = toPosix(path.relative(CWD, path.resolve(path.dirname(absFile), spec)));
          const targetSlice = resolved.match(/\/features\/([^/]+)(?:\/|$)/);
          if (targetSlice && targetSlice[1] !== mySlice) {
            errors.push(
              `${rel}:${lineNo} -> Cross-feature relative import "${spec}" into slice "${targetSlice[1]}" banned!`,
            );
          }
        }
      }

      // 6. One-way FSD: shared/ must NEVER import from features/, pages/, or app/
      if (/\/src\/shared\//.test(rel)) {
        if (
          /^@(?:features|pages|app)\//.test(spec) ||
          /(?:\.\.\/)+(?:features|pages|app)\//.test(spec)
        ) {
          errors.push(
            `${rel}:${lineNo} -> One-way FSD violation in shared/: cannot import "${spec}".`,
          );
        }
      }

      // 7. Thin pages/ rule: pages/ must NEVER import another page
      if (/\/src\/pages\//.test(rel) && /^@pages\//.test(spec)) {
        errors.push(
          `${rel}:${lineNo} -> Cross-page import "${spec}" banned! Extract shared UI into @domain/* or @repo/ui.`,
        );
      }

      // 8. Edge isolation (worker/ and functions/ must NEVER import apps/* or @domain/*; share edge-safe schemas via @repo/contracts only)
      if (isEdgeDir) {
        if (/^@app\//.test(spec) || /(?:\.\.\/)+apps\//.test(spec)) {
          errors.push(
            `${rel}:${lineNo} -> Edge boundary violation: "${spec}" banned inside ${rel.split("/")[0]}/! Never import frontend apps/* into Worker/Functions.`,
          );
        }
        if (/^@domain\//.test(spec) || /(?:\.\.\/)+packages\/domains\//.test(spec)) {
          errors.push(
            `${rel}:${lineNo} -> Edge boundary violation: "${spec}" banned inside ${rel.split("/")[0]}/! Share edge-safe schemas via @repo/contracts only.`,
          );
        }
      }
    }
  });
}

function checkFolderTree(srcRoot) {
  if (!fs.existsSync(srcRoot)) return;
  const stack = [srcRoot];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = toPosix(path.relative(CWD, full));
      const base = entry.name;
      const baseLower = base.toLowerCase();

      if (BANNED_FOLDERS.has(baseLower)) {
        errors.push(
          `${rel} -> Banned Atomic/junk folder name "${base}". Use Autonomous Vertical-Slice FSD names.`,
        );
      }

      const isDynamicPage = /\/pages\//.test(rel) && DYNAMIC_PAGE_RE.test(base);
      if (!isDynamicPage && !KEBAB_RE.test(base)) {
        errors.push(
          `${rel} -> Folder "${base}" must be lowercase kebab-case (Windows/Linux CI safety).`,
        );
      }

      stack.push(full);
    }
  }
}

function checkDomainSliceBudget(domainSrcDir) {
  const featuresDir = path.join(domainSrcDir, "features");
  if (!fs.existsSync(featuresDir)) return;
  const slices = fs
    .readdirSync(featuresDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  if (slices.length > 12) {
    const rel = toPosix(path.relative(CWD, domainSrcDir));
    warnings.push(
      `[DOMAIN-BUDGET] ${rel} has ${slices.length} vertical slices (target ceiling = 12). Split next cohesive module into a new packages/domains/<name>/ via Signal 2.`,
    );
  }
}

// 1. Check imports
const filesToScan = stagedOnly ? getStagedFiles() : walkSourceFiles(scopeDir);
for (const f of filesToScan) {
  checkFileImports(f);
}

// 2. Check folder naming & domain 12-slice budget
const srcRoots = [];
if (scopeDir !== CWD) {
  const localSrc = path.join(scopeDir, "src");
  if (fs.existsSync(localSrc)) {
    srcRoots.push(localSrc);
    if (toPosix(path.relative(CWD, scopeDir)).startsWith("packages/domains/")) {
      checkDomainSliceBudget(localSrc);
    }
  }
} else {
  if (fs.existsSync(path.join(CWD, "src"))) srcRoots.push(path.join(CWD, "src"));
  for (const base of ["apps", "packages/domains"]) {
    const fullBase = path.join(CWD, base);
    if (!fs.existsSync(fullBase)) continue;
    for (const entry of fs.readdirSync(fullBase, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const s = path.join(fullBase, entry.name, "src");
      if (fs.existsSync(s)) {
        srcRoots.push(s);
        if (base === "packages/domains") checkDomainSliceBudget(s);
      }
    }
  }
}

const BANNED_REGISTRY_CATEGORIES = new Set([
  "other",
  "others",
  "misc",
  "miscellaneous",
  "general",
  "temp",
  "default",
  "uncategorized",
]);

function checkRegistryFiles(srcRoot) {
  if (!fs.existsSync(srcRoot)) return;
  const stack = [srcRoot];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!entry.isFile() || !/-registry\.tsx?$/.test(entry.name)) continue;

      const rel = toPosix(path.relative(CWD, full));
      const code = fs.readFileSync(full, "utf8");

      if (!/REGISTRY_BASE_PATH\s*=\s*["']\/[a-z0-9-]+["']/.test(code)) {
        errors.push(
          `${rel} -> Missing valid export REGISTRY_BASE_PATH = "/<base>" (required for zero-manual route discovery).`,
        );
      }

      // Extract declared category IDs from REGISTRY_CATEGORIES (or CATEGORIES)
      const declaredCats = new Set();
      const catBlockMatch = code.match(
        /CATEGORIES\s*(?::[^=]+)?=\s*\[([\s\S]*?)\]\s*(?:as\s+const)?;/,
      );
      if (catBlockMatch) {
        const idRe = /\bid\s*:\s*["']([a-z0-9][a-z0-9-]*)["']/g;
        let cm;
        while ((cm = idRe.exec(catBlockMatch[1])) !== null) {
          if (BANNED_REGISTRY_CATEGORIES.has(cm[1])) {
            errors.push(
              `${rel} -> Banned generic registry category "${cm[1]}". Use an exact business domain category (sales, gst-tax, inventory, opd-clinic, accounts, staff-ops).`,
            );
          }
          declaredCats.add(cm[1]);
        }
      }

      // Validate slugs: unique, kebab-case, matching defs/<slug>.ts(x), and valid category membership
      const seenSlugs = new Set();
      const defsDir = path.join(path.dirname(full), "defs");
      const slugRe = /\bslug\s*:\s*["']([^"']+)["']/g;
      let sm;
      while ((sm = slugRe.exec(code)) !== null) {
        const slug = sm[1];
        if (!KEBAB_RE.test(slug)) {
          errors.push(`${rel} -> Registry slug "${slug}" must be lowercase kebab-case.`);
        }
        if (seenSlugs.has(slug)) {
          errors.push(`${rel} -> Duplicate registry slug "${slug}" detected!`);
        }
        seenSlugs.add(slug);

        const defTs = path.join(defsDir, `${slug}.ts`);
        const defTsx = path.join(defsDir, `${slug}.tsx`);
        if (fs.existsSync(defsDir) && !fs.existsSync(defTs) && !fs.existsSync(defTsx)) {
          errors.push(
            `${rel} -> Registry slug "${slug}" is missing its lazy definition file defs/${slug}.ts(x).`,
          );
        }
      }

      if (declaredCats.size > 0) {
        const entryCatRe = /\bcategory\s*:\s*["']([^"']+)["']/g;
        let ecm;
        while ((ecm = entryCatRe.exec(code)) !== null) {
          const cat = ecm[1];
          if (BANNED_REGISTRY_CATEGORIES.has(cat)) {
            errors.push(
              `${rel} -> Banned generic entry category "${cat}". Assign it to its exact business category.`,
            );
          } else if (!declaredCats.has(cat)) {
            errors.push(
              `${rel} -> Orphan/mismatched entry category "${cat}" is NOT declared in CATEGORIES (${[...declaredCats].join(", ")}).`,
            );
          }
        }
      }
    }
  }
}

for (const root of srcRoots) {
  checkFolderTree(root);
  checkRegistryFiles(root);
}

for (const w of warnings) {
  console.warn(w);
}

if (errors.length > 0) {
  console.error("\n[FSD-ARCH ERROR] Architecture boundary violation(s) detected:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log(
  `[FSD-ARCH OK] Checked ${filesToScan.length} file(s) across ${srcRoots.length} source root(s) with 0 violations.`,
);

import tseslint from "typescript-eslint";

const BANNED_PATHS = [
  // Banned Frontend Frameworks & Legacy Bloat
  { name: "react", message: "Banned! Use SolidJS only (Zero React/Next.js)." },
  { name: "react-dom", message: "Banned! Use SolidJS only." },
  { name: "next", message: "Banned! Next.js requires Node SSR; use static SolidJS + Vite." },
  { name: "vue", message: "Banned! Use SolidJS only." },
  { name: "svelte", message: "Banned! Use SolidJS only." },
  { name: "jquery", message: "Banned! Use SolidJS reactive primitives." },
  { name: "axios", message: "Banned! Use native fetch()." },
  { name: "lodash", message: "Banned! Use native ES6 array/object helpers." },
  { name: "moment", message: "Banned! Use native Intl.DateTimeFormat / Date." },
  {
    name: "uuid",
    message: "Banned! Use zero-dep RFC 9562 uuidv7() from @repo/contracts or @shared/lib/uuidv7.",
  },
  {
    name: "shortid",
    message: "Banned! Use zero-dep RFC 9562 uuidv7() from @repo/contracts or @shared/lib/uuidv7.",
  },
  {
    name: "steiger",
    message: "Banned! Use zero-dep scripts/check-fsd-boundaries.mjs (lint:arch).",
  },
  { name: "bootstrap", message: "Banned! Use Tailwind CSS v4." },
  { name: "framer-motion", message: "Banned! Use CSS transitions." },
  // Banned Legacy & Raster PDF Libraries
  {
    name: "pdf-lib",
    message: "Banned! Use Typst WASM (@myriaddreamin/typst.ts) with local static .ttf fonts.",
  },
  { name: "@pdf-lib/fontkit", message: "Banned! Use Typst WASM (@myriaddreamin/typst.ts)." },
  { name: "jspdf", message: "Banned! Use Typst WASM (@myriaddreamin/typst.ts)." },
  { name: "jspdf-autotable", message: "Banned! Use Typst WASM (@myriaddreamin/typst.ts)." },
  { name: "pdfmake", message: "Banned! Use Typst WASM (@myriaddreamin/typst.ts)." },
  { name: "html2canvas", message: "Banned! Never rasterize PDFs; use Typst WASM." },
  {
    name: "electron-pos-printer",
    message: "Banned! Use client WebUSB/WebSerial raw ESC/POS bytes.",
  },
  // Banned Heavy QR & Barcode Libraries
  { name: "qrcode", message: "Banned! Use zero-dep 'uqr' (~2 KB inline SVG)." },
  { name: "qrcode.react", message: "Banned! Use zero-dep 'uqr'." },
  { name: "react-qr-code", message: "Banned! Use zero-dep 'uqr'." },
  { name: "qr-code-styling", message: "Banned! Use zero-dep 'uqr'." },
  { name: "jsbarcode", message: "Banned! Use Typst vector or native TSPL/ZPL." },
  { name: "bwip-js", message: "Banned! Use 'uqr' inline SVG." },
  { name: "html5-qrcode", message: "Banned! Use native USB/Bluetooth HID scanners." },
  // Banned Server / Paid-VPS DB Drivers & Client JWT Libs
  { name: "pg", message: "Banned! Strictly Serverless: use Firebase or Cloudflare D1 only." },
  { name: "postgres", message: "Banned! Strictly Serverless: use Firebase or Cloudflare D1 only." },
  { name: "mysql2", message: "Banned! Strictly Serverless: use Firebase or Cloudflare D1 only." },
  { name: "mongodb", message: "Banned! Strictly Serverless: use Firebase or Cloudflare D1 only." },
  { name: "mongoose", message: "Banned! Strictly Serverless: use Firebase or Cloudflare D1 only." },
  { name: "redis", message: "Banned! Use Cloudflare KV or Firebase." },
  { name: "ioredis", message: "Banned! Use Cloudflare KV or Firebase." },
  { name: "@supabase/supabase-js", message: "Banned! Use Firebase or Cloudflare D1 only." },
  { name: "jsonwebtoken", message: "Banned! Use Firebase Auth or Web Crypto HttpOnly cookies." },
  { name: "jwt-decode", message: "Banned! Use Firebase Auth or HttpOnly session cookies." },
];

const BASE_BANNED_PATTERNS = [
  {
    group: [
      "next/*",
      "@angular/*",
      "@sveltejs/*",
      "@emotion/*",
      "@prisma/*",
      "meilisearch*",
      "@meilisearch/*",
      "@elastic/*",
      "algoliasearch*",
      "typesense*",
    ],
    message: "Banned package family under FreeWeb Serverless rules (GEMINI.md Section 4).",
  },
  {
    group: [
      "@repo/*/src/*",
      "@domain/*/src/*",
      "**/packages/*/src/*",
      "**/packages/domains/*/src/*",
    ],
    message:
      "Monorepo boundary violation! Import workspace packages ONLY via public root barrel (@repo/ui, @repo/contracts, @domain/<name>) — deep /src/* imports are banned.",
  },
  {
    group: ["**/apps/*"],
    message: "Boundary violation! Never import from apps/* via relative paths.",
  },
];

const APP_ALIAS_ISOLATION_PATTERN = {
  group: ["@app/*", "**/apps/*"],
  message:
    "Boundary violation! Shared packages, domains, and edge functions must NEVER import from apps/* or @app/*.",
};

const DOMAIN_ISOLATION_PATTERN = {
  group: ["@domain/*", "**/packages/domains/*"],
  message:
    "Domain boundary violation! Domains and shared packages must NEVER import sibling @domain/* packages. Share contracts via @repo/* and compose domains inside apps/web/src/pages/*.",
};

export default [
  {
    ignores: [
      "dist/**",
      "apps/*/dist/**",
      "packages/*/dist/**",
      "packages/domains/*/dist/**",
      "dist-types/**",
      "apps/*/dist-types/**",
      "packages/*/dist-types/**",
      "packages/domains/*/dist-types/**",
      "node_modules/**",
      "apps/*/node_modules/**",
      "packages/*/node_modules/**",
      "packages/domains/*/node_modules/**",
      ".wrangler/**",
      ".turbo/**",
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: [
      "src/**/*.{ts,tsx}",
      "apps/*/src/**/*.{ts,tsx}",
      "packages/*/src/**/*.{ts,tsx}",
      "packages/domains/*/src/**/*.{ts,tsx}",
      "functions/**/*.{ts,tsx}",
    ],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: BANNED_PATHS,
          patterns: BASE_BANNED_PATTERNS,
        },
      ],
    },
  },
  // Strict Domain & Shared Isolation Wall — preserves ALL BANNED_PATHS & BASE_BANNED_PATTERNS (zero Flat-Config override loss!)
  {
    files: [
      "packages/domains/*/src/**/*.{ts,tsx}",
      "packages/ui/src/**/*.{ts,tsx}",
      "packages/contracts/src/**/*.{ts,tsx}",
      "packages/db-client/src/**/*.{ts,tsx}",
      "packages/pdf-typst/src/**/*.{ts,tsx}",
      "functions/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: BANNED_PATHS,
          patterns: [
            ...BASE_BANNED_PATTERNS,
            APP_ALIAS_ISOLATION_PATTERN,
            DOMAIN_ISOLATION_PATTERN,
          ],
        },
      ],
    },
  },
];

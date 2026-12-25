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
  // Banned Heavy Spreadsheet & Browser AV/Parser Libraries (08-dynamic-schema-grid.md)
  {
    name: "xlsx",
    message:
      "Banned! Use on-demand lazy dynamic import('hucre/xlsx') / import('hucre') per 08-dynamic-schema-grid.md.",
  },
  {
    name: "exceljs",
    message:
      "Banned! Use on-demand lazy dynamic import('hucre/xlsx') per 08-dynamic-schema-grid.md.",
  },
  {
    name: "papaparse",
    message:
      "Banned! CSV upload is blocked; use 0 KB UTF-8 BOM CSV exporter on-demand per 08-dynamic-schema-grid.md.",
  },
  {
    name: "magika",
    message:
      "Banned! Use CDR + 0 KB 2-Layer Structural/Malware Guard per 08-dynamic-schema-grid.md.",
  },
  {
    name: "@google/magika",
    message:
      "Banned! Use CDR + 0 KB 2-Layer Structural/Malware Guard per 08-dynamic-schema-grid.md.",
  },
  // HARD-LOCKED Auth Allowlist Guard — Banned External Auth SaaS, DIY Frameworks, Paid SMS/OTP & Legacy Hash Libs (09-master-auth-architecture.md)
  {
    name: "firebase/auth",
    importNames: [
      "signInWithEmailAndPassword",
      "createUserWithEmailAndPassword",
      "sendSignInLinkToEmail",
      "isSignInWithEmailLink",
      "signInWithEmailLink",
      "sendPasswordResetEmail",
      "signInWithPhoneNumber",
      "linkWithPhoneNumber",
      "RecaptchaVerifier",
      "PhoneAuthProvider",
      "EmailAuthProvider",
    ],
    message:
      "HARD-LOCKED! Firebase Email/Password & Paid SMS Phone Auth are banned. Verify Passkey/NIST Passphrase/Admin QR in Cloud Function (@simplewebauthn/server) and use signInWithCustomToken() + HttpOnly/DBSC per 09-master-auth-architecture.md.",
  },
  {
    name: "auth0",
    message:
      "HARD-LOCKED! Use Closed Auth Allowlist (@simplewebauthn/* + WebCrypto/scrypt/Argon2id + DBSC + mTLS) per 09-master-auth-architecture.md.",
  },
  {
    name: "clerk",
    message: "HARD-LOCKED! Paid Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "okta",
    message: "HARD-LOCKED! Paid Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "kinde",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "stytch",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "workos",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "descope",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "magic-sdk",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "fusionauth",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "keycloak-js",
    message: "HARD-LOCKED! External Auth system banned per 09-master-auth-architecture.md.",
  },
  {
    name: "keycloak-connect",
    message: "HARD-LOCKED! External Auth system banned per 09-master-auth-architecture.md.",
  },
  {
    name: "firebaseui",
    message: "HARD-LOCKED! Default FirebaseUI auth banned per 09-master-auth-architecture.md.",
  },
  {
    name: "firebaseui-web",
    message: "HARD-LOCKED! Default FirebaseUI auth banned per 09-master-auth-architecture.md.",
  },
  {
    name: "aws-amplify",
    message: "HARD-LOCKED! External Auth SDK banned per 09-master-auth-architecture.md.",
  },
  {
    name: "amazon-cognito-identity-js",
    message: "HARD-LOCKED! External Auth SDK banned per 09-master-auth-architecture.md.",
  },
  {
    name: "frontegg",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "propelauth",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "hanko",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "passage-auth",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "corbado",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "mojoauth",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "sawo",
    message: "HARD-LOCKED! External Auth SaaS banned per 09-master-auth-architecture.md.",
  },
  {
    name: "otpless",
    message: "HARD-LOCKED! External OTP/Auth SDK banned per 09-master-auth-architecture.md.",
  },
  {
    name: "better-auth",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth framework banned; use Closed Auth Allowlist per 09-master-auth-architecture.md.",
  },
  {
    name: "lucia",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth framework banned; use Closed Auth Allowlist per 09-master-auth-architecture.md.",
  },
  {
    name: "oslo",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth helper banned; use native WebCrypto + Closed Auth Allowlist per 09-master-auth-architecture.md.",
  },
  {
    name: "passport",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth framework banned per 09-master-auth-architecture.md.",
  },
  {
    name: "next-auth",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth framework banned per 09-master-auth-architecture.md.",
  },
  {
    name: "grant",
    message:
      "HARD-LOCKED! Unauthorized third-party Auth framework banned per 09-master-auth-architecture.md.",
  },
  {
    name: "iron-session",
    message:
      "HARD-LOCKED! Use native WebCrypto HttpOnly + DBSC sessions per 09-master-auth-architecture.md.",
  },
  {
    name: "express-session",
    message:
      "HARD-LOCKED! Use native WebCrypto HttpOnly + DBSC sessions per 09-master-auth-architecture.md.",
  },
  {
    name: "cookie-session",
    message:
      "HARD-LOCKED! Use native WebCrypto HttpOnly + DBSC sessions per 09-master-auth-architecture.md.",
  },
  {
    name: "@hono/auth-js",
    message:
      "HARD-LOCKED! Unauthorized Auth wrapper banned; use hono core + Closed Auth Allowlist per 09-master-auth-architecture.md.",
  },
  {
    name: "arctic",
    message: "HARD-LOCKED! Unauthorized Auth helper banned per 09-master-auth-architecture.md.",
  },
  {
    name: "openauth",
    message: "HARD-LOCKED! Unauthorized Auth system banned per 09-master-auth-architecture.md.",
  },
  {
    name: "twilio",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "vonage",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "nexmo",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "msg91",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "fast2sms",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "plivo",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "sinch",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "messagebird",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "infobip",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "kaleyra",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "gupshup",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "textlocal",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "exotel",
    message: "HARD-LOCKED! Paid SMS OTP is permanently banned per 09-master-auth-architecture.md.",
  },
  {
    name: "authy",
    message:
      "HARD-LOCKED! Paid MFA SDK banned; use WebAuthn/WebCrypto TOTP per 09-master-auth-architecture.md.",
  },
  {
    name: "speakeasy",
    message:
      "HARD-LOCKED! Legacy unmaintained TOTP lib banned; use zero-dep WebCrypto RFC 6238 TOTP per 09-master-auth-architecture.md.",
  },
  {
    name: "bcrypt",
    message:
      "HARD-LOCKED! Use WebCrypto PBKDF2(100k)+Pepper, Node crypto.scrypt, or Argon2id per 09-master-auth-architecture.md.",
  },
  {
    name: "bcryptjs",
    message:
      "HARD-LOCKED! Use WebCrypto PBKDF2(100k)+Pepper, Node crypto.scrypt, or Argon2id per 09-master-auth-architecture.md.",
  },
  {
    name: "password-hash",
    message: "HARD-LOCKED! Legacy weak password hashing banned per 09-master-auth-architecture.md.",
  },
  {
    name: "pbkdf2",
    message:
      "HARD-LOCKED! Use native WebCrypto crypto.subtle PBKDF2 per 09-master-auth-architecture.md.",
  },
  {
    name: "crypto-js",
    message:
      "HARD-LOCKED! Legacy crypto-js banned; use native WebCrypto / Node crypto per 09-master-auth-architecture.md.",
  },
  {
    name: "md5",
    message: "HARD-LOCKED! Broken MD5 hash banned per 09-master-auth-architecture.md.",
  },
  {
    name: "sha1",
    message: "HARD-LOCKED! Broken SHA1 password hash banned per 09-master-auth-architecture.md.",
  },
  {
    name: "jose",
    message:
      "HARD-LOCKED! Client-side DIY JWT banned; use HttpOnly + DBSC cookies / Firebase createCustomToken per 09-master-auth-architecture.md.",
  },
  {
    name: "jwt-simple",
    message: "HARD-LOCKED! DIY JWT banned per 09-master-auth-architecture.md.",
  },
  { name: "njwt", message: "HARD-LOCKED! DIY JWT banned per 09-master-auth-architecture.md." },
  // HARD-LOCKED Worker Router & Validation Lock — ONLY Hono (Mode B worker/**) + Valibot + Web Standards allowed (v14.6)
  {
    name: "express",
    message:
      "HARD-LOCKED! Use Hono (Mode B worker/**) or zero-router Pages Functions per 09-master-auth-architecture.md.",
  },
  {
    name: "fastify",
    message:
      "HARD-LOCKED! Use Hono (Mode B worker/**) or zero-router Pages Functions per 09-master-auth-architecture.md.",
  },
  {
    name: "koa",
    message:
      "HARD-LOCKED! Use Hono (Mode B worker/**) or zero-router Pages Functions per 09-master-auth-architecture.md.",
  },
  {
    name: "itty-router",
    message:
      "HARD-LOCKED! Standardize exclusively on Hono for Mode B Cloudflare Workers per 09-master-auth-architecture.md.",
  },
  {
    name: "elysia",
    message:
      "HARD-LOCKED! Standardize exclusively on Hono for Mode B Cloudflare Workers per 09-master-auth-architecture.md.",
  },
  {
    name: "restify",
    message: "HARD-LOCKED! Use Hono (Mode B worker/**) per 09-master-auth-architecture.md.",
  },
  {
    name: "hapi",
    message: "HARD-LOCKED! Use Hono (Mode B worker/**) per 09-master-auth-architecture.md.",
  },
  {
    name: "trpc",
    message:
      "HARD-LOCKED! Use typed Hono + Valibot REST endpoints per 09-master-auth-architecture.md.",
  },
  {
    name: "zod",
    message:
      "HARD-LOCKED! Standardize exclusively on Valibot (~1 KB) across frontend & edge per GEMINI.md.",
  },
  {
    name: "yup",
    message:
      "HARD-LOCKED! Standardize exclusively on Valibot (~1 KB) across frontend & edge per GEMINI.md.",
  },
  {
    name: "joi",
    message:
      "HARD-LOCKED! Standardize exclusively on Valibot (~1 KB) across frontend & edge per GEMINI.md.",
  },
  {
    name: "ajv",
    message:
      "HARD-LOCKED! Standardize exclusively on Valibot (~1 KB) across frontend & edge per GEMINI.md.",
  },
  {
    name: "cookie",
    message:
      "HARD-LOCKED! Use hono/cookie or native Web Standards headers per 09-master-auth-architecture.md.",
  },
  {
    name: "cookie-parser",
    message:
      "HARD-LOCKED! Use hono/cookie or native Web Standards headers per 09-master-auth-architecture.md.",
  },
  {
    name: "body-parser",
    message: "HARD-LOCKED! Use native Request.json() / Hono per 09-master-auth-architecture.md.",
  },
  {
    name: "cors",
    message:
      "HARD-LOCKED! Use hono/cors or native Response headers per 09-master-auth-architecture.md.",
  },
  {
    name: "helmet",
    message:
      "HARD-LOCKED! Use hono/secure-headers or public/_headers per 09-master-auth-architecture.md.",
  },
  // Banned Paid Realtime Brokers, Socket.io & Grid CRDTs (10-realtime-sync-engine.md)
  {
    name: "pusher",
    message:
      "Banned! Use Cloudflare SQLite DO Hibernation / Go WS Hub per 10-realtime-sync-engine.md.",
  },
  {
    name: "pusher-js",
    message: "Banned! Use native WebSocket + Leader Lock per 10-realtime-sync-engine.md.",
  },
  {
    name: "ably",
    message: "Banned! Paid realtime brokers are banned per 10-realtime-sync-engine.md.",
  },
  {
    name: "pubnub",
    message: "Banned! Paid realtime brokers are banned per 10-realtime-sync-engine.md.",
  },
  {
    name: "socket.io",
    message: "Banned! Use native RFC 6455 WebSocket per 10-realtime-sync-engine.md.",
  },
  {
    name: "socket.io-client",
    message: "Banned! Use native browser WebSocket per 10-realtime-sync-engine.md.",
  },
  {
    name: "yjs",
    message: "Banned! CRDTs for tabular grids are banned per 10-realtime-sync-engine.md.",
  },
  {
    name: "automerge",
    message: "Banned! CRDTs for tabular grids are banned per 10-realtime-sync-engine.md.",
  },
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
      "@auth0/*",
      "@clerk/*",
      "@okta/*",
      "@kinde-oss/*",
      "@stytch/*",
      "@workos-inc/*",
      "@descope/*",
      "@magic-sdk/*",
      "@fusionauth/*",
      "@ory/*",
      "@aws-amplify/*",
      "@supabase/auth-helpers-*",
      "@supabase/ssr",
      "@frontegg/*",
      "@propelauth/*",
      "@teamhanko/*",
      "@passageidentity/*",
      "@corbado/*",
      "otpless-*",
      "@lucia-auth/*",
      "@oslojs/*",
      "passport-*",
      "@auth/*",
      "supertokens-*",
      "@openauthjs/*",
      "@twilio/*",
      "@vonage/*",
      "@sinch/*",
      "@duo-labs/*",
      "@koa/*",
      "@hapi/*",
      "@nestjs/*",
      "@trpc/*",
      "@automerge/*",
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
      "worker/**/*.{ts,tsx}",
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
      "worker/**/*.{ts,tsx}",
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

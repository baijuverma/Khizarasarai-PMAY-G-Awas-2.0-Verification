import { expect, test } from "@playwright/test";
import { resolveAuditRoutes } from "./audit-routes.mjs";

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-375", width: 375, height: 812 },
] as const;

const { mode, stack, routes } = resolveAuditRoutes();

test.describe(`UI Hygiene & Multi-Screen Audit [${mode} | ${stack} | ${routes.length} route(s)]`, () => {
  test.describe.configure({ mode: "parallel" });

  for (const route of routes) {
    test(`Audit ${route} (1440 / 768 / 375)`, async ({ page }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const apiServerErrors: string[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => {
        pageErrors.push(err.message);
      });
      // Catch Cloudflare Pages Functions / D1 5xx edge crashes immediately
      page.on("response", (res) => {
        if (res.url().includes("/api/") && res.status() >= 500) {
          apiServerErrors.push(`${res.status()} ${res.url()}`);
        }
      });

      // Mock external Cloudflare Worker API during static preview audits so CORS/un-deployed
      // remote endpoints never cause false console errors or hit live D1 quotas.
      await page.route("https://pmayg-api.baiju-verma.workers.dev/api/**", async (reqRoute) => {
        const reqUrl = new URL(reqRoute.request().url());
        const reqOrigin = reqRoute.request().headers()["origin"] || "http://127.0.0.1:4173";
        const headers = {
          "Access-Control-Allow-Origin": reqOrigin,
          "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key",
          "Cache-Control": "no-store",
          "Content-Type": "application/json; charset=utf-8",
        };
        if (reqRoute.request().method() === "OPTIONS") {
          await reqRoute.fulfill({ status: 204, headers });
          return;
        }
        let body: Record<string, unknown> = { ok: true };
        if (reqUrl.pathname === "/api/meta") {
          body = { ok: true, meta: null };
        } else if (reqUrl.pathname === "/api/shared-batches") {
          body = { ok: true, batches: {} };
        } else if (reqUrl.pathname === "/api/jc-directory") {
          body = { ok: true, entries: [], has_more: false, next_cursor: null };
        } else if (reqUrl.pathname === "/api/beneficiaries") {
          body = { ok: true, records: [], count: 0, has_more: false, next_cursor: null };
        } else if (reqUrl.pathname === "/api/health") {
          body = { ok: true, service: "pmayg-api", database: "khizarsarai-pmayg-db", total: 0 };
        }
        await reqRoute.fulfill({ status: 200, headers, body: JSON.stringify(body) });
      });

      // Load each route ONCE (Firebase onSnapshot/RTDB WebSocket & Cloudflare SSE safe - never hangs on networkidle)
      await page.setViewportSize({ width: VIEWPORTS[0].width, height: VIEWPORTS[0].height });
      await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20_000 });
      await page.waitForFunction(
        () => {
          const root = document.getElementById("root");
          return Boolean(root && root.children.length > 0);
        },
        { timeout: 10_000 },
      );

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.evaluate(async () => {
          if (document.fonts?.ready) await document.fonts.ready;
          await new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          );
        });

        const audit = await page.evaluate(() => {
          const missingAria = [...document.querySelectorAll("button")]
            .filter(
              (b) =>
                b.offsetParent !== null &&
                !b.innerText.trim() &&
                !b.getAttribute("aria-label") &&
                !b.getAttribute("aria-labelledby"),
            )
            .map((b) => b.outerHTML.slice(0, 80));

          const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
          const duplicateIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

          const brokenImgs = [...document.querySelectorAll("img")]
            .filter((img) => img.offsetParent !== null && (!img.complete || img.naturalWidth === 0))
            .map((img) => img.getAttribute("src") ?? img.outerHTML.slice(0, 80));

          const overflow =
            document.documentElement.scrollWidth > document.documentElement.clientWidth;
          return { missingAria, duplicateIds, brokenImgs, overflow };
        });

        expect(
          audit.missingAria,
          `[${vp.name}] ${route}: Icon-only buttons missing aria-label`,
        ).toEqual([]);
        expect(
          audit.duplicateIds,
          `[${vp.name}] ${route}: Duplicate DOM id attributes found`,
        ).toEqual([]);
        expect(
          audit.brokenImgs,
          `[${vp.name}] ${route}: Broken images (naturalWidth === 0)`,
        ).toEqual([]);
        expect(audit.overflow, `[${vp.name}] ${route}: Horizontal overflow detected`).toBe(false);
      }

      expect(
        apiServerErrors,
        `${route}: Cloudflare Pages Function / D1 5xx error detected`,
      ).toEqual([]);
      expect(consoleErrors, `${route}: Browser console errors detected`).toEqual([]);
      expect(pageErrors, `${route}: Uncaught page errors detected`).toEqual([]);
    });
  }
});

export const CORE_ROUTES: readonly string[];
export const DYNAMIC_ROUTE_SAMPLES: Record<string, string>;
export function discoverAllRoutes(): string[];
export function discoverChangedRoutes(): string[];
export function detectServerlessStack(): "cloudflare-pages-d1" | "firebase-static" | "static-spa";
export function resolveAuditRoutes(): {
  mode: "ALL" | "DIFF+CORE";
  stack: "cloudflare-pages-d1" | "firebase-static" | "static-spa";
  routes: string[];
};

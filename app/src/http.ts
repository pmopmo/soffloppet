import type { SafeHtml } from "./views/html";

// Strict CSP: only same-origin styles/images, no scripts in stage 1, no third parties.
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export type CacheMode = "public" | "private";

/**
 * Public pages may be cached briefly; anything with personal data (confirmation pages,
 * PDFs) must use "private", which sends no-store.
 */
export function htmlResponse(
  body: SafeHtml,
  init: { status?: number; cache?: CacheMode } = {},
): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Cache-Control",
    init.cache === "public" ? "public, max-age=60" : "no-store, private",
  );
  return new Response(body.toString(), { status: init.status ?? 200, headers });
}

export function textResponse(text: string, status = 200): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "text/plain; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(text, { status, headers });
}

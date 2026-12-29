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

/** Extra headers for pages that carry personal data or a private token. */
export function markPrivate(res: Response): Response {
  res.headers.set("Cache-Control", "no-store, private");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/** 303 See Other (POST/redirect/GET). Never cached. */
export function redirect(location: string): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Location", location);
  headers.set("Cache-Control", "no-store, private");
  return new Response(null, { status: 303, headers });
}

/**
 * Rejects cross-site form posts. There are no cookies, so this isn't CSRF protection of a
 * session; it stops other sites from creating registrations through a visitor's browser.
 *
 * Sec-Fetch-Site decides when present (all current browsers send it). The Origin header is
 * only a fallback: because our pages use `Referrer-Policy: no-referrer`, browsers send
 * `Origin: null` on our own form posts, so "null" can't count as a foreign origin.
 */
export function isSameOriginPost(request: Request): boolean {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("Origin");
  if (origin && origin !== "null" && origin !== new URL(request.url).origin) return false;
  return true;
}

export const MAX_FORM_BYTES = 8 * 1024;

/** Reads an urlencoded form body, or null if it is too large or of the wrong type. */
export async function readSmallForm(request: Request): Promise<URLSearchParams | null> {
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.startsWith("application/x-www-form-urlencoded")) return null;
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_FORM_BYTES) return null;
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_FORM_BYTES) return null;
  return new URLSearchParams(text);
}

/** A private PDF (personal data): never cached, never indexed, shown in the browser's viewer. */
export function pdfResponse(bytes: Uint8Array, filename: string): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/pdf");
  headers.set("Content-Disposition", `inline; filename="${filename}"`);
  headers.set("Content-Length", String(bytes.byteLength));
  return markPrivate(new Response(bytes, { status: 200, headers }));
}

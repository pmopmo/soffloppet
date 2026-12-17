// Best-effort rate limiting with the Workers Rate Limiting binding (spec §5). The counters are
// per Cloudflare location and approximate; this stops floods and scripted abuse, it is not an
// exact quota. Limits are set in wrangler.jsonc.

import { htmlResponse } from "./http";
import { html } from "./views/html";
import { page } from "./views/layout";

export type LimiterName = "REGISTER_LIMITER" | "PRIVATE_LIMITER";

/**
 * The visitor's IP is the only key available for anonymous visitors. Cloudflare's docs
 * advise against IP keys because people share them (households, schools, mobile networks),
 * so the limits are generous: 10 registrations and 60 private-page/PDF loads per minute.
 * The key never leaves Cloudflare and is not logged or stored.
 */
function clientKey(request: Request, scope: string): string {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  return `${scope}:${ip}`;
}

/** True if the request may go ahead. A missing or failing binding never blocks visitors. */
export async function allowRequest(
  request: Request,
  env: Partial<Record<LimiterName, RateLimit>>,
  limiter: LimiterName,
): Promise<boolean> {
  const binding = env[limiter];
  if (!binding) return true;
  try {
    const { success } = await binding.limit({ key: clientKey(request, limiter) });
    return success;
  } catch (err) {
    console.error("ratelimit_error", err instanceof Error ? err.name : "unknown");
    return true;
  }
}

export function tooManyRequests(): Response {
  const body = html`<div class="container stack">
  <h1>Lugn i stolen</h1>
  <p>Vi har fått väldigt många förfrågningar från din anslutning på kort tid. Luta dig tillbaka en minut och försök sedan igen.</p>
  <p>Delar du internetanslutning med många andra, till exempel på en skola eller ett kontor, kan det vara någon annan som har bråttom.</p>
</div>`;
  const res = htmlResponse(page({ title: "För många förfrågningar", body }), { status: 429 });
  res.headers.set("Retry-After", "60");
  return res;
}

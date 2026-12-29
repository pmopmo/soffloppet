import { purgeExpiredRegistrations } from "./db/registrations";
import { swedishToday } from "./domain/dates";
import { SECURITY_HEADERS, textResponse } from "./http";
import { allowRequest, type LimiterName, tooManyRequests } from "./ratelimit";
import { confirmationPage } from "./routes/confirmation";
import { deleteRegistrationRoute } from "./routes/delete";
import { errorPage, notFoundPage } from "./routes/errors";
import { eventPage } from "./routes/event";
import { reportFinishRoute } from "./routes/finish";
import { homePage } from "./routes/home";
import { pdfDownload } from "./routes/pdf";
import { privacyPage } from "./routes/privacy";
import { registrationFormPage, submitRegistration } from "./routes/registration";

// Static files in ./public are served by the platform before this handler runs;
// everything else (all HTML) is rendered here.

type Handler = (request: Request, env: Env, params: Record<string, string>) => Promise<Response>;

interface Route {
  method: "GET" | "POST";
  pattern: URLPattern;
  handler: Handler;
  /** Best-effort per-visitor rate limit (src/ratelimit.ts). */
  limiter?: LimiterName;
}

const routes: Route[] = [
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/" }),
    handler: (_r, env) => homePage(env),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/lopp/:slug" }),
    handler: (_r, env, p) => eventPage(env, p.slug ?? ""),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/lopp/:slug/anmalan" }),
    handler: (_r, env, p) => registrationFormPage(env, p.slug ?? ""),
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/lopp/:slug/anmalan" }),
    handler: (r, env, p) => submitRegistration(r, env, p.slug ?? ""),
    limiter: "REGISTER_LIMITER",
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId" }),
    handler: (r, env, p) => confirmationPage(r, env, p.publicId ?? ""),
    limiter: "PRIVATE_LIMITER",
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId/:file.pdf" }),
    handler: (r, env, p) => pdfDownload(r, env, p.publicId ?? "", p.file ?? ""),
    limiter: "PRIVATE_LIMITER",
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId/malgang" }),
    handler: (r, env, p) => reportFinishRoute(r, env, p.publicId ?? ""),
    limiter: "PRIVATE_LIMITER",
  },
  {
    method: "POST",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId/radera" }),
    handler: (r, env, p) => deleteRegistrationRoute(r, env, p.publicId ?? ""),
    limiter: "PRIVATE_LIMITER",
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/integritet" }),
    handler: async (_r, env) => privacyPage(env),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/healthz" }),
    handler: async (_r, env) => {
      await env.DB.prepare("SELECT 1").first();
      return textResponse("ok");
    },
  },
];

/**
 * Permanent redirect from the www host to the bare domain. GET/HEAD get 301; anything else
 * 308, so a form post keeps its method and body. Static files are served before the Worker,
 * so only Worker routes redirect; that's harmless (same files on both hosts).
 */
function redirectToApex(request: Request, url: URL): Response {
  url.hostname = url.hostname.slice(4);
  const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
  const res = new Response(null, { status, headers: SECURITY_HEADERS });
  res.headers.set("Location", url.toString());
  res.headers.set("Cache-Control", "public, max-age=3600");
  return res;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    // www.soffloppet.se → soffloppet.se, same path and query (one canonical address).
    if (url.hostname.startsWith("www.")) return redirectToApex(request, url);
    try {
      const allowed = new Set<string>();
      for (const route of routes) {
        const match = route.pattern.exec(url);
        if (!match) continue;
        allowed.add(route.method);
        if (route.method === "GET") allowed.add("HEAD");
        const isHead = request.method === "HEAD" && route.method === "GET";
        if (request.method !== route.method && !isHead) continue;
        const params = Object.fromEntries(
          Object.entries(match.pathname.groups).filter(
            (e): e is [string, string] => typeof e[1] === "string",
          ),
        );
        if (route.limiter && !(await allowRequest(request, env, route.limiter))) {
          return tooManyRequests();
        }
        return await route.handler(request, env, params);
      }
      if (allowed.size > 0) {
        const res = textResponse("Method Not Allowed", 405);
        res.headers.set("Allow", [...allowed].join(", "));
        return res;
      }
      return notFoundPage();
    } catch (err) {
      // Log only the technical error, never request URLs (they may carry private tokens).
      console.error(
        "unhandled_error",
        err instanceof Error ? err.name : "unknown",
        err instanceof Error ? err.message : "",
      );
      return errorPage();
    }
  },

  /** Daily cron (wrangler.jsonc): deletes registrations past the retention period. */
  async scheduled(_controller, env): Promise<void> {
    const days = Number.parseInt(env.RETENTION_DAYS, 10);
    if (!Number.isInteger(days) || days < 1) {
      console.error("retention_skipped", "invalid RETENTION_DAYS");
      return;
    }
    const deleted = await purgeExpiredRegistrations(env.DB, swedishToday(), days);
    // Counts only, no personal data.
    console.log("retention_purge", deleted);
  },
} satisfies ExportedHandler<Env>;

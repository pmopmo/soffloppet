import { textResponse } from "./http";
import { confirmationPage } from "./routes/confirmation";
import { errorPage, notFoundPage } from "./routes/errors";
import { eventPage } from "./routes/event";
import { homePage } from "./routes/home";
import { pdfDownload } from "./routes/pdf";
import { registrationFormPage, submitRegistration } from "./routes/registration";

// Static files in ./public are served by the platform before this handler runs;
// everything else (all HTML) is rendered here.

type Handler = (request: Request, env: Env, params: Record<string, string>) => Promise<Response>;

interface Route {
  method: "GET" | "POST";
  pattern: URLPattern;
  handler: Handler;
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
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId" }),
    handler: (r, env, p) => confirmationPage(r, env, p.publicId ?? ""),
  },
  {
    method: "GET",
    pattern: new URLPattern({ pathname: "/anmalan/:publicId/:file.pdf" }),
    handler: (r, env, p) => pdfDownload(r, env, p.publicId ?? "", p.file ?? ""),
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

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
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
} satisfies ExportedHandler<Env>;

import { textResponse } from "./http";
import { errorPage, notFoundPage } from "./routes/errors";
import { homePage } from "./routes/home";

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
      let pathMatched = false;
      for (const route of routes) {
        const match = route.pattern.exec(url);
        if (!match) continue;
        pathMatched = true;
        const isHead = request.method === "HEAD" && route.method === "GET";
        if (request.method !== route.method && !isHead) continue;
        const params = Object.fromEntries(
          Object.entries(match.pathname.groups).filter(
            (e): e is [string, string] => typeof e[1] === "string",
          ),
        );
        return await route.handler(request, env, params);
      }
      if (pathMatched) {
        const res = textResponse("Method Not Allowed", 405);
        res.headers.set("Allow", "GET, HEAD, POST");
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

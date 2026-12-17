import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { visitorRequest } from "./helpers";

const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(
    visitorRequest(`http://127.0.0.1:8787${path}`, { redirect: "follow", ...init }),
  );

describe("home page (smoke test through the Worker)", () => {
  it("renders the featured event in Swedish with the fictional notice", async () => {
    const res = await fetchApp("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const body = await res.text();
    expect(body).toContain('<html lang="sv">');
    expect(body).toContain("Mellandagsvilan 2026");
    expect(body).toContain("26–31 december 2026");
    expect(body).toContain("Sofflocket Extreme");
    expect(body).toContain("fiktivt evenemang");
  });

  it("shows the registration button only while registration is open", async () => {
    // Today (when the suite runs) may be after the race; compute the expectation honestly.
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(
      new Date(),
    );
    const openNow = today <= "2026-12-31";
    const body = await (await fetchApp("/")).text();
    expect(body.includes('href="/lopp/mellandagsvilan-2026/anmalan"')).toBe(openNow);

    await env.DB.prepare("UPDATE events SET status = 'closed' WHERE kind = 'race'").run();
    const closed = await (await fetchApp("/")).text();
    expect(closed).not.toContain("/anmalan");
    expect(closed).toContain("Anmälan stängd");
  });

  it("hides draft events", async () => {
    await env.DB.prepare("UPDATE events SET status = 'draft' WHERE kind = 'race'").run();
    const body = await (await fetchApp("/")).text();
    expect(body).not.toContain("Mellandagsvilan 2026");
    expect(body).toContain("Inga lopp just nu");
  });

  it("sends the security headers from spec §5", async () => {
    const res = await fetchApp("/");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("other routes", () => {
  it("returns a Swedish 404 page that is not cached", async () => {
    const res = await fetchApp("/finns-inte");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(await res.text()).toContain("Sidan hittades inte");
  });

  it("answers the health check from D1", async () => {
    const res = await fetchApp("/healthz");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("rejects unsupported methods", async () => {
    const res = await fetchApp("/", { method: "POST" });
    expect(res.status).toBe(405);
  });
});

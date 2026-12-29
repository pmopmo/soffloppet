import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { visitorRequest } from "./helpers";

const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(
    visitorRequest(`http://127.0.0.1:8787${path}`, { redirect: "follow", ...init }),
  );

const setDates = (slug: string, startsOn: string, endsOn: string) =>
  env.DB.prepare("UPDATE events SET starts_on = ?1, ends_on = ?2 WHERE slug = ?3")
    .bind(startsOn, endsOn, slug)
    .run();

describe("home page (smoke test through the Worker)", () => {
  it("renders the featured event in Swedish with the fictional notice", async () => {
    // Independent of today's date: only Mellandagsvilan, as seeded.
    await env.DB.prepare(
      "UPDATE events SET status = 'draft' WHERE slug = 'varsloheten-2027'",
    ).run();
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

  it("features the next race once the current one has ended", async () => {
    await setDates("mellandagsvilan-2026", "2000-12-26", "2000-12-31");
    await setDates("varsloheten-2027", "2099-03-13", "2099-03-14");
    const body = await (await fetchApp("/")).text();
    expect(body).toContain("Vårslöheten 2027");
    expect(body).toContain("13–14 mars 2099");
    expect(body).toContain('href="/lopp/varsloheten-2027/anmalan"');
    expect(body).not.toContain("Mellandagsvilan 2026");
  });

  it("serves the Vårslöheten race page and form with its own classes", async () => {
    await setDates("varsloheten-2027", "2099-03-13", "2099-03-14");
    const race = await fetchApp("/lopp/varsloheten-2027");
    expect(race.status).toBe(200);
    expect(await race.text()).toContain("Vårens första stillasittande");
    const form = await (await fetchApp("/lopp/varsloheten-2027/anmalan")).text();
    expect(form).toContain('value="soffmotionar"');
    expect(form).toContain('value="sofflocket-extreme"');
  });

  it("shows the registration button only while registration is open", async () => {
    await env.DB.prepare(
      "UPDATE events SET status = 'draft' WHERE slug = 'varsloheten-2027'",
    ).run();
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

describe("www host", () => {
  const raw = (url: string, init?: RequestInit) =>
    exports.default.fetch(visitorRequest(url, { redirect: "manual", ...init }));

  it("redirects www to the bare domain permanently, keeping path and query", async () => {
    const res = await raw("https://www.soffloppet.se/lopp/mellandagsvilan-2026?x=1&y=å");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe(
      "https://soffloppet.se/lopp/mellandagsvilan-2026?x=1&y=%C3%A5",
    );
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("uses 308 for posts so the method and body survive", async () => {
    const res = await raw("https://www.soffloppet.se/lopp/mellandagsvilan-2026/anmalan", {
      method: "POST",
      body: "a=1",
    });
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe(
      "https://soffloppet.se/lopp/mellandagsvilan-2026/anmalan",
    );
  });

  it("leaves the bare domain and localhost alone", async () => {
    expect((await raw("https://soffloppet.se/healthz")).status).toBe(200);
    expect((await raw("http://127.0.0.1:8787/healthz")).status).toBe(200);
  });
});

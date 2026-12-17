import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { purgeExpiredRegistrations } from "../src/db/registrations";
import worker from "../src/index";
import { allowRequest } from "../src/ratelimit";
import { randomIp, visitorRequest } from "./helpers";

const ORIGIN = "http://127.0.0.1:8787";
const SLUG = "mellandagsvilan-2026";
const EVENT_ID = "evt_mellandagsvilan_2026";

const fetchApp = (path: string, init?: RequestInit, ip?: string) =>
  exports.default.fetch(visitorRequest(`${ORIGIN}${path}`, init, ip));

const form = (
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN, ...headers },
  body: new URLSearchParams(fields).toString(),
});

async function register(displayName = "Åsa Öberg") {
  const html = await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text();
  const formToken = /name="token" value="([^"]+)"/.exec(html)?.[1] ?? "";
  const res = await fetchApp(
    `/lopp/${SLUG}/anmalan`,
    form({
      token: formToken,
      displayName,
      raceClass: "ultravila",
      greeting: "Hej",
      rightToName: "ja",
    }),
  );
  expect(res.status).toBe(303);
  const [path = "", query = ""] = (res.headers.get("Location") ?? "").split("?");
  const publicId = path.split("/").pop() ?? "";
  return { path, query, publicId, token: new URLSearchParams(query).get("token") ?? "", formToken };
}

const count = async (sql: string, ...args: unknown[]) =>
  (
    await env.DB.prepare(sql)
      .bind(...args)
      .first<{ n: number }>()
  )?.n ?? -1;

beforeEach(async () => {
  await env.DB.prepare("UPDATE events SET ends_on = '2099-12-31' WHERE id = ?1")
    .bind(EVENT_ID)
    .run();
});

describe("privacy page", () => {
  it("is public, linked from every page, and states retention and deletion", async () => {
    const res = await fetchApp("/integritet");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = await res.text();
    expect(body).toContain("<h1>Integritet och personuppgifter</h1>");
    expect(body).toContain("raderas automatiskt 90 dagar efter");
    expect(body).toContain("Radera anmälan");
    expect(body).toContain("Integritetsskyddsmyndigheten");
    // No contact address configured locally: the page must not show an empty mailto.
    expect(body).not.toContain("mailto:");
    for (const path of ["/", `/lopp/${SLUG}`, `/lopp/${SLUG}/anmalan`]) {
      expect(await (await fetchApp(path)).text(), path).toContain('href="/integritet"');
    }
  });
});

describe("deleting a registration through the private link", () => {
  it("offers a delete form with the token in a hidden field on the confirmation page", async () => {
    const r = await register();
    const body = await (await fetchApp(`${r.path}?${r.query}`)).text();
    expect(body).toContain(`action="/anmalan/${r.publicId}/radera"`);
    expect(body).toContain(`<input type="hidden" name="token" value="${r.token}">`);
    expect(body).toMatch(/type="checkbox" id="confirm-delete" name="confirm" value="ja" required/);
  });

  it("deletes registration and participant for good; link and PDFs stop working", async () => {
    const r = await register("Radera Mig");
    const res = await fetchApp(
      `/anmalan/${r.publicId}/radera`,
      form({ token: r.token, confirm: "ja" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(await res.text()).toContain("Anmälan är raderad");

    expect(
      await count("SELECT COUNT(*) AS n FROM registrations WHERE public_id = ?1", r.publicId),
    ).toBe(0);
    expect(
      await count("SELECT COUNT(*) AS n FROM participants WHERE display_name = 'Radera Mig'"),
    ).toBe(0);
    expect((await fetchApp(`${r.path}?${r.query}`)).status).toBe(404);
    expect((await fetchApp(`${r.path}/startbevis.pdf?${r.query}`)).status).toBe(404);
    // Deleting again: same 404 as any unknown link.
    const again = await fetchApp(
      `/anmalan/${r.publicId}/radera`,
      form({ token: r.token, confirm: "ja" }),
    );
    expect(again.status).toBe(404);
  });

  it("never reuses the bib number of a deleted registration", async () => {
    const a = await register("Först");
    await fetchApp(`/anmalan/${a.publicId}/radera`, form({ token: a.token, confirm: "ja" }));
    await register("Sedan");
    const bibs = await env.DB.prepare(
      "SELECT r.bib_number AS b FROM registrations r JOIN participants p ON p.id = r.participant_id WHERE p.display_name = 'Sedan'",
    ).first<{ b: number }>();
    expect(bibs?.b).toBe(2);
  });

  it("needs the ticked confirmation box", async () => {
    const r = await register();
    const res = await fetchApp(`/anmalan/${r.publicId}/radera`, form({ token: r.token }));
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("Kryssa i rutan");
    expect(
      await count("SELECT COUNT(*) AS n FROM registrations WHERE public_id = ?1", r.publicId),
    ).toBe(1);
  });

  it("refuses wrong tokens, other people's tokens, token in the URL only, and cross-site posts", async () => {
    const a = await register("Anna");
    const b = await register("Bertil");
    const attempts: [RequestInit, string, number][] = [
      [form({ token: b.token, confirm: "ja" }), "", 404],
      [form({ token: "A".repeat(43), confirm: "ja" }), "", 404],
      [form({ confirm: "ja" }), `?token=${a.token}`, 404],
      [
        form(
          { token: a.token, confirm: "ja" },
          { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" },
        ),
        "",
        403,
      ],
    ];
    for (const [init, query, status] of attempts) {
      expect((await fetchApp(`/anmalan/${a.publicId}/radera${query}`, init)).status).toBe(status);
    }
    expect(await count("SELECT COUNT(*) AS n FROM registrations")).toBe(2);
  });

  it("a stale registration form cannot bring a deleted registration back as the same link", async () => {
    // Re-posting the original form after deleting creates a NEW registration (new public ID
    // and bib); the deleted one stays deleted. Documented in PROGRESS.md.
    const r = await register("Tillbaka");
    await fetchApp(`/anmalan/${r.publicId}/radera`, form({ token: r.token, confirm: "ja" }));
    const res = await fetchApp(
      `/lopp/${SLUG}/anmalan`,
      form({
        token: r.formToken,
        displayName: "Tillbaka",
        raceClass: "ultravila",
        rightToName: "ja",
      }),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).not.toContain(r.publicId);
  });
});

describe("retention", () => {
  async function registrationsEndingOn(endsOn: string) {
    await env.DB.prepare("UPDATE events SET ends_on = ?1 WHERE id = ?2")
      .bind("2099-12-31", EVENT_ID)
      .run();
    const r = await register("Gammal Deltagare");
    await env.DB.prepare("UPDATE events SET starts_on = ?1, ends_on = ?1 WHERE id = ?2")
      .bind(endsOn, EVENT_ID)
      .run();
    return r;
  }

  it("deletes registrations of races that ended more than RETENTION_DAYS ago", async () => {
    await registrationsEndingOn("2026-01-01");
    const historicalBefore = await count("SELECT COUNT(*) AS n FROM participants");
    // 2026-04-01 is exactly 90 days after: kept. 2026-04-02: deleted.
    expect(await purgeExpiredRegistrations(env.DB, "2026-04-01", 90)).toBe(0);
    expect(await purgeExpiredRegistrations(env.DB, "2026-04-02", 90)).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM registrations")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM participants")).toBe(historicalBefore - 1);
    // The historical archive (results without registrations) is untouched.
    expect(await count("SELECT COUNT(*) AS n FROM results")).toBe(32);
    expect(await count("SELECT COUNT(*) AS n FROM participants WHERE id LIKE 'par_arkiv_%'")).toBe(
      32,
    );
  });

  it("keeps registrations of races that are still running or ended recently", async () => {
    await register("Pågående");
    expect(await purgeExpiredRegistrations(env.DB, "2026-12-17", 90)).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM registrations")).toBe(1);
  });

  it("runs from the daily cron trigger", async () => {
    await registrationsEndingOn("2000-01-01");
    await worker.scheduled({ cron: "17 3 * * *", scheduledTime: Date.now(), noRetry() {} }, env);
    expect(await count("SELECT COUNT(*) AS n FROM registrations")).toBe(0);
  });
});

describe("rate limiting", () => {
  it("allows 10 registration posts per visitor per minute, then answers 429 in Swedish", async () => {
    const ip = randomIp();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      // Invalid posts (no name) are enough: the limiter runs before any work is done.
      const res = await fetchApp(`/lopp/${SLUG}/anmalan`, form({ token: "x" }), ip);
      statuses.push(res.status);
      if (res.status === 429) {
        expect(res.headers.get("Retry-After")).toBe("60");
        expect(await res.text()).toContain("Lugn i stolen");
      }
    }
    expect(statuses.slice(0, 10).every((s) => s !== 429)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
    // Another visitor is not affected.
    expect((await fetchApp(`/lopp/${SLUG}/anmalan`, form({ token: "x" }))).status).not.toBe(429);
  });

  it("limits private pages and PDFs separately (60 per minute)", async () => {
    const ip = randomIp();
    const statuses = await Promise.all(
      Array.from(
        { length: 62 },
        async () => (await fetchApp("/anmalan/AAAAAAAAAAAAAAAA?token=x", {}, ip)).status,
      ),
    );
    expect(statuses.filter((s) => s === 429)).toHaveLength(2);
    // Public pages are not limited (they are cheap and cached).
    expect((await fetchApp("/", {}, ip)).status).toBe(200);
  });

  it("never blocks visitors when the binding is missing or failing", async () => {
    const req = new Request(ORIGIN);
    expect(await allowRequest(req, {}, "REGISTER_LIMITER")).toBe(true);
    const broken = { limit: () => Promise.reject(new Error("down")) } as unknown as RateLimit;
    expect(await allowRequest(req, { REGISTER_LIMITER: broken }, "REGISTER_LIMITER")).toBe(true);
    const full = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    expect(await allowRequest(req, { REGISTER_LIMITER: full }, "REGISTER_LIMITER")).toBe(false);
  });
});

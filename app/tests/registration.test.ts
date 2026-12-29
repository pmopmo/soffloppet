import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { visitorRequest } from "./helpers";

const ORIGIN = "http://127.0.0.1:8787";
const SLUG = "mellandagsvilan-2026";
const EVENT_ID = "evt_mellandagsvilan_2026";

const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(visitorRequest(`${ORIGIN}${path}`, init));

async function getFormToken(): Promise<string> {
  const html = await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text();
  const token = /name="token" value="([^"]+)"/.exec(html)?.[1];
  if (!token) throw new Error("no token in form");
  return token;
}

function post(fields: Record<string, string>, headers: Record<string, string> = {}) {
  return fetchApp(`/lopp/${SLUG}/anmalan`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN, ...headers },
    body: new URLSearchParams(fields).toString(),
  });
}

const fields = (token: string, overrides: Record<string, string> = {}) => ({
  token,
  displayName: "Åsa Öberg",
  raceClass: "soffelit",
  style: "klassisk",
  greeting: "God jul, Anna!",
  rightToName: "ja",
  ...overrides,
});

async function register(overrides: Record<string, string> = {}) {
  const token = await getFormToken();
  const res = await post(fields(token, overrides));
  expect(res.status).toBe(303);
  const location = res.headers.get("Location") ?? "";
  const match = /^\/anmalan\/([A-Za-z0-9_-]{16})\?token=([A-Za-z0-9_-]{43})$/.exec(location);
  if (!match) throw new Error(`unexpected redirect: ${location}`);
  return { location, publicId: match[1] as string, token: match[2] as string, formToken: token };
}

const bibOf = async (publicId: string) =>
  (
    await env.DB.prepare("SELECT bib_number FROM registrations WHERE public_id = ?1")
      .bind(publicId)
      .first<{ bib_number: number }>()
  )?.bib_number;

beforeEach(async () => {
  // Keep the race open no matter when the suite runs.
  await env.DB.prepare("UPDATE events SET ends_on = '2099-12-31' WHERE id = ?1")
    .bind(EVENT_ID)
    .run();
});

describe("event page", () => {
  it("shows the race with classes, styles and the registration button", async () => {
    const res = await fetchApp(`/lopp/${SLUG}`);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('<h1 id="event-title">Mellandagsvilan 2026</h1>');
    expect(body).toContain("Sofflocket Extreme");
    expect(body).toContain("Fristil");
    expect(body).toContain(`href="/lopp/${SLUG}/anmalan"`);
  });

  it("returns 404 for unknown, draft and historical events", async () => {
    expect((await fetchApp("/lopp/finns-inte")).status).toBe(404);
    expect((await fetchApp("/lopp/kuddbytet-1967")).status).toBe(404);
    await env.DB.prepare("UPDATE events SET status = 'draft' WHERE id = ?1").bind(EVENT_ID).run();
    expect((await fetchApp(`/lopp/${SLUG}`)).status).toBe(404);
    expect((await fetchApp(`/lopp/${SLUG}/anmalan`)).status).toBe(404);
  });
});

describe("registration form", () => {
  it("is private (no-store, noindex) and carries a fresh token each time", async () => {
    const res = await fetchApp(`/lopp/${SLUG}/anmalan`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    const body = await res.text();
    expect(body).toContain('name="displayName"');
    expect(body).toContain('maxlength="60"');
    expect(body).toContain("Jag har rätt att anmäla deltagaren");
    expect(await getFormToken()).not.toBe(await getFormToken());
  });

  it("shows a closed page instead of the form, and refuses posts, when the event is closed", async () => {
    const token = await getFormToken();
    await env.DB.prepare("UPDATE events SET status = 'closed' WHERE id = ?1").bind(EVENT_ID).run();
    const page = await fetchApp(`/lopp/${SLUG}/anmalan`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("är stängd");
    const res = await post(fields(token));
    expect(res.status).toBe(409);
    const count = await env.DB.prepare("SELECT count(*) AS n FROM registrations").first<{
      n: number;
    }>();
    expect(count?.n).toBe(0);
  });

  it("closes automatically after the last race day", async () => {
    await env.DB.prepare(
      "UPDATE events SET starts_on = '2020-01-01', ends_on = '2020-01-02' WHERE id = ?1",
    )
      .bind(EVENT_ID)
      .run();
    expect(await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text()).toContain("är stängd");
  });
});

describe("submitting a registration", () => {
  it("creates the registration, allocates bib 1 and redirects to the private link", async () => {
    const { publicId, token, formToken } = await register();
    expect(token).toBe(formToken);
    const row = await env.DB.prepare(
      `SELECT r.bib_number, r.style, r.gift_recipient_name, r.access_token_hash, r.idempotency_key,
              r.publication_consent, p.display_name, rc.code
       FROM registrations r JOIN participants p ON p.id = r.participant_id
       JOIN race_classes rc ON rc.id = r.race_class_id WHERE r.public_id = ?1`,
    )
      .bind(publicId)
      .first();
    expect(row).toMatchObject({
      bib_number: 1,
      style: "klassisk",
      gift_recipient_name: "God jul, Anna!",
      display_name: "Åsa Öberg",
      code: "soffelit",
      publication_consent: 0,
    });
    expect(row?.access_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.access_token_hash).toBe(row?.idempotency_key);
  });

  it("never stores the token itself anywhere in the database", async () => {
    const { token } = await register();
    const { results: tables } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
    ).all<{ name: string }>();
    expect(tables.length).toBeGreaterThan(5);
    for (const { name } of tables) {
      const { results } = await env.DB.prepare(`SELECT * FROM "${name}"`).all();
      expect(JSON.stringify(results), name).not.toContain(token);
    }
  });

  it("gives consecutive bib numbers", async () => {
    const a = await register({ displayName: "Första" });
    const b = await register({ displayName: "Andra" });
    expect([await bibOf(a.publicId), await bibOf(b.publicId)]).toEqual([1, 2]);
  });

  it("treats a repeated submission of the same form as one registration", async () => {
    const token = await getFormToken();
    const first = await post(fields(token));
    const second = await post(fields(token, { displayName: "Ändrat namn" }));
    expect(second.headers.get("Location")).toBe(first.headers.get("Location"));
    const stats = await env.DB.prepare(
      `SELECT (SELECT count(*) FROM registrations) AS regs,
              (SELECT count(*) FROM participants WHERE id NOT LIKE 'par_arkiv%') AS people,
              (SELECT next_bib FROM bib_counters WHERE event_id = ?1) AS next_bib`,
    )
      .bind(EVENT_ID)
      .first();
    expect(stats).toEqual({ regs: 1, people: 1, next_bib: 2 });
  });

  it("re-renders the form with Swedish errors, kept values and the same token (422)", async () => {
    const token = await getFormToken();
    const res = await post(
      fields(token, { displayName: "", raceClass: "", rightToName: "", greeting: "<b>hej</b>" }),
    );
    expect(res.status).toBe(422);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.text();
    expect(body).toContain("Anmälan kunde inte skickas");
    expect(body).toContain("Ange deltagarens namn.");
    expect(body).toContain("Välj en tävlingsklass.");
    expect(body).toContain("Bekräfta att du har rätt");
    expect(body).toContain('aria-invalid="true"');
    expect(body).toContain(`value="${token}"`);
    expect(body).toContain('value="&lt;b&gt;hej&lt;/b&gt;"');
    const count = await env.DB.prepare("SELECT count(*) AS n FROM registrations").first<{
      n: number;
    }>();
    expect(count?.n).toBe(0);
  });

  it("accepts a real browser's own form post (Origin: null under no-referrer)", async () => {
    // What Chrome/Firefox/Safari send for our form: Referrer-Policy no-referrer makes the
    // Origin header "null", while Sec-Fetch-Site still says same-origin.
    const browser = { Origin: "null", "Sec-Fetch-Site": "same-origin" };
    expect((await post(fields(await getFormToken()), browser)).status).toBe(303);
    // Older browsers without Sec-Fetch-Site: "null" is not treated as a foreign origin.
    expect((await post(fields(await getFormToken()), { Origin: "null" })).status).toBe(303);
    // Sec-Fetch-Site decides when present, whatever Origin says.
    const sameSite = { Origin: ORIGIN, "Sec-Fetch-Site": "same-site" };
    expect((await post(fields(await getFormToken()), sameSite)).status).toBe(403);
  });

  it("refuses cross-site posts, wrong content types and oversized bodies", async () => {
    const token = await getFormToken();
    expect((await post(fields(token), { Origin: "https://evil.example" })).status).toBe(403);
    expect((await post(fields(token), { "Sec-Fetch-Site": "cross-site" })).status).toBe(403);
    const json = await fetchApp(`/lopp/${SLUG}/anmalan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify(fields(token)),
    });
    expect(json.status).toBe(413);
    expect((await post(fields(token, { greeting: "x".repeat(9000) }))).status).toBe(413);
    const count = await env.DB.prepare("SELECT count(*) AS n FROM registrations").first<{
      n: number;
    }>();
    expect(count?.n).toBe(0);
  });
});

describe("concurrent registrations (spec §12)", () => {
  it("50 simultaneous registrations get 50 different, gap-free bib numbers", async () => {
    const tokens = await Promise.all(Array.from({ length: 50 }, getFormToken));
    const responses = await Promise.all(
      tokens.map((t, i) => post(fields(t, { displayName: `Deltagare ${i + 1}` }))),
    );
    expect(responses.every((r) => r.status === 303)).toBe(true);
    const { results } = await env.DB.prepare(
      "SELECT bib_number FROM registrations WHERE event_id = ?1 ORDER BY bib_number",
    )
      .bind(EVENT_ID)
      .all<{ bib_number: number }>();
    expect(results.map((r) => r.bib_number)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    const counter = await env.DB.prepare("SELECT next_bib FROM bib_counters WHERE event_id = ?1")
      .bind(EVENT_ID)
      .first<{ next_bib: number }>();
    expect(counter?.next_bib).toBe(51);
  });

  it("10 simultaneous submissions of the same form create exactly one registration", async () => {
    const token = await getFormToken();
    const responses = await Promise.all(Array.from({ length: 10 }, () => post(fields(token))));
    const locations = new Set(responses.map((r) => r.headers.get("Location")));
    expect(responses.every((r) => r.status === 303)).toBe(true);
    expect(locations.size).toBe(1);
    const stats = await env.DB.prepare(
      `SELECT (SELECT count(*) FROM registrations) AS regs,
              (SELECT next_bib FROM bib_counters WHERE event_id = ?1) AS next_bib`,
    )
      .bind(EVENT_ID)
      .first();
    expect(stats).toEqual({ regs: 1, next_bib: 2 });
  });
});

describe("private confirmation page", () => {
  it("shows the registration with bib number, private link and the bearer warning", async () => {
    const { location, token } = await register({ displayName: "Åsa <Öberg>" });
    const res = await fetchApp(location);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    const body = await res.text();
    expect(body).toContain("Åsa &lt;Öberg&gt;");
    expect(body).not.toContain("Åsa <Öberg>");
    expect(body).toContain('class="bib__number">1<');
    expect(body).toContain("Soffelit");
    expect(body).toContain("Klassisk stil");
    expect(body).toContain("God jul, Anna!");
    expect(body).toContain(`${ORIGIN}${location}`.replace("?token=", "?token="));
    expect(body).toContain(token);
    expect(body).toContain("Den som har länken kan se uppgifterna.");
  });

  it("gives the same 404 for a wrong token, another registration's token, or no token", async () => {
    const a = await register({ displayName: "Anna" });
    const b = await register({ displayName: "Bertil" });
    const attempts = [
      `/anmalan/${a.publicId}?token=${b.token}`,
      `/anmalan/${a.publicId}?token=${"A".repeat(43)}`,
      `/anmalan/${a.publicId}`,
      `/anmalan/${a.publicId}?token=${a.token.slice(0, -1)}`,
      `/anmalan/${"x".repeat(16)}?token=${a.token}`,
    ];
    const bodies = new Set<string>();
    for (const path of attempts) {
      const res = await fetchApp(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      const body = await res.text();
      expect(body).not.toContain("Anna");
      expect(body).not.toContain("Bertil");
      bodies.add(body);
    }
    expect(bodies.size).toBe(1);
  });

  it("hides cancelled registrations", async () => {
    const { location, publicId } = await register();
    await env.DB.prepare(
      "UPDATE registrations SET cancelled_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE public_id = ?1",
    )
      .bind(publicId)
      .run();
    expect((await fetchApp(location)).status).toBe(404);
  });
});

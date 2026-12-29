import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { purgeExpiredRegistrations } from "../src/db/registrations";
import {
  diplomaAvailable,
  durationToInput,
  formatDuration,
  racePhase,
  validateFinish,
} from "../src/domain/results";
import { FONTS } from "../src/pdf/templates.generated";
import type { FontKey } from "../src/pdf/types";
import { visitorRequest } from "./helpers";

const ORIGIN = "http://127.0.0.1:8787";
const SLUG = "mellandagsvilan-2026";
const EVENT_ID = "evt_mellandagsvilan_2026";

const fetchApp = (path: string, init?: RequestInit) =>
  exports.default.fetch(visitorRequest(`${ORIGIN}${path}`, init));

const post = (fields: Record<string, string>, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN, ...headers },
  body: new URLSearchParams(fields).toString(),
});

const setRaceDates = (startsOn: string, endsOn: string) =>
  env.DB.prepare("UPDATE events SET starts_on = ?1, ends_on = ?2 WHERE id = ?3")
    .bind(startsOn, endsOn, EVENT_ID)
    .run();

async function register(displayName = "Åsa Öberg") {
  const form = await (await fetchApp(`/lopp/${SLUG}/anmalan`)).text();
  const formToken = /name="token" value="([^"]+)"/.exec(form)?.[1] ?? "";
  const res = await fetchApp(
    `/lopp/${SLUG}/anmalan`,
    post({ token: formToken, displayName, raceClass: "soffelit", rightToName: "ja" }),
  );
  expect(res.status).toBe(303);
  const location = res.headers.get("Location") ?? "";
  const [path = ""] = location.split("?");
  const publicId = path.split("/").pop() ?? "";
  return { publicId, token: formToken, page: location };
}

const finish = (publicId: string, fields: Record<string, string>, headers = {}) =>
  fetchApp(`/anmalan/${publicId}/malgang`, post(fields, headers));

const resultRows = (publicId: string) =>
  env.DB.prepare(
    `SELECT s.status, s.duration_seconds, s.event_id, s.participant_id = r.participant_id AS same
     FROM results s JOIN registrations r ON r.id = s.registration_id WHERE r.public_id = ?1`,
  )
    .bind(publicId)
    .all<{ status: string; duration_seconds: number | null; event_id: string; same: number }>();

const latin1 = (bytes: ArrayBuffer) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return s;
};
const hexOf = (text: string, font: FontKey) =>
  [...text].map((ch) => (FONTS[font].gid[ch] ?? 0).toString(16).padStart(4, "0")).join("");

describe("results domain", () => {
  const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

  it("knows the race phase in Swedish time", () => {
    expect(racePhase("2026-12-26", "2026-12-31", at("2026-12-25"))).toBe("before");
    expect(racePhase("2026-12-26", "2026-12-31", at("2026-12-26"))).toBe("racing");
    expect(racePhase("2026-12-26", "2026-12-31", at("2026-12-31"))).toBe("racing");
    expect(racePhase("2026-12-26", "2026-12-31", at("2027-01-01"))).toBe("after");
    // 23:30 UTC on 25 Dec is already 26 Dec in Sweden.
    expect(racePhase("2026-12-26", "2026-12-31", new Date("2026-12-25T23:30:00Z"))).toBe("racing");
  });

  it("offers the diploma after a finish, or to everyone once the race is over", () => {
    expect(diplomaAvailable(false, "before")).toBe(false);
    expect(diplomaAvailable(false, "racing")).toBe(false);
    expect(diplomaAvailable(true, "racing")).toBe(true);
    expect(diplomaAvailable(false, "after")).toBe(true);
  });

  it("validates the optional finishing time", () => {
    expect(validateFinish({ hours: "", minutes: "" })).toEqual({ ok: true, durationSeconds: null });
    expect(validateFinish({ hours: " 3 ", minutes: "15" })).toEqual({
      ok: true,
      durationSeconds: 11700,
    });
    expect(validateFinish({ hours: "2", minutes: "" })).toEqual({
      ok: true,
      durationSeconds: 7200,
    });
    expect(validateFinish({ hours: "", minutes: "0" })).toEqual({ ok: true, durationSeconds: 0 });
    expect(validateFinish({ hours: "999", minutes: "59" })).toEqual({
      ok: true,
      durationSeconds: 999 * 3600 + 59 * 60,
    });
    for (const [hours, minutes, message] of [
      ["abc", "", "siffror"],
      ["-1", "", "siffror"],
      ["1.5", "", "siffror"],
      ["١", "", "siffror"],
      ["1000", "", "högst 999"],
      ["1", "60", "högst 59"],
    ] as const) {
      const r = validateFinish({ hours, minutes });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain(message);
    }
  });

  it("formats durations in Swedish and back into form values", () => {
    expect(formatDuration(11700)).toBe("3 tim 15 min");
    expect(formatDuration(3600)).toBe("1 tim");
    expect(formatDuration(300)).toBe("5 min");
    expect(formatDuration(0)).toBe("0 min");
    expect(formatDuration(999 * 3600 + 59 * 60)).toBe("999 tim 59 min");
    expect(durationToInput(11700)).toEqual({ hours: "3", minutes: "15" });
    expect(durationToInput(null)).toEqual({ hours: "", minutes: "" });
  });
});

describe("reporting a finish through the private link", () => {
  beforeEach(async () => {
    // Racing: started long ago, ends far in the future (registration stays open).
    await setRaceDates("2000-01-01", "2099-12-31");
  });

  it("shows 'Pågående' and the finish form while the race is on, but no diploma yet", async () => {
    const { page, publicId, token } = await register();
    const html = await (await fetchApp(page)).text();
    expect(html).toContain('id="malgang"');
    expect(html).toContain("Pågående");
    expect(html).toContain(`action="/anmalan/${publicId}/malgang"`);
    expect(html).toContain("Rapportera målgång");
    expect(html).not.toContain("diplom.pdf");
    expect(html).toContain("Diplomet finns här när du har rapporterat målgång");
    const pdf = await fetchApp(`/anmalan/${publicId}/diplom.pdf?token=${token}`);
    expect(pdf.status).toBe(404);
    expect(pdf.headers.get("Content-Type")).toContain("text/html");
    expect(pdf.headers.get("Cache-Control")).toContain("no-store");
    expect(await pdf.text()).toContain("Diplomet är inte klart än");
  });

  it("records the finish, redirects back and unlocks the diploma", async () => {
    const { page, publicId, token } = await register();
    const res = await finish(publicId, { token, hours: "3", minutes: "15" });
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/anmalan/${publicId}?token=${token}#malgang`);
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    const { results } = await resultRows(publicId);
    expect(results).toEqual([
      { status: "finished", duration_seconds: 11700, event_id: EVENT_ID, same: 1 },
    ]);

    const html = await (await fetchApp(page)).text();
    expect(html).toContain("I mål");
    expect(html).toContain("3 tim 15 min");
    expect(html).toContain("Spara ny sluttid");
    expect(html).toContain(`/anmalan/${publicId}/diplom.pdf?token=${token}`);

    const pdf = await fetchApp(`/anmalan/${publicId}/diplom.pdf?token=${token}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdf.headers.get("Cache-Control")).toContain("no-store");
    expect(pdf.headers.get("Content-Disposition")).toMatch(/filename="diplom-\d+\.pdf"/);
    const text = latin1(await pdf.arrayBuffer());
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text).toContain(hexOf("Åsa Öberg", "bold"));
    expect(text).toContain(hexOf("har fullföljt", "regular"));
    expect(text).toContain(hexOf("3 tim 15 min", "bold"));
    expect(text).toContain(hexOf("Delad förstaplats", "bold"));
  });

  it("lets the participant correct or remove the time, keeping one result", async () => {
    const { page, publicId, token } = await register();
    await finish(publicId, { token, hours: "3", minutes: "15" });
    expect((await finish(publicId, { token, hours: "", minutes: "" })).status).toBe(303);
    const { results } = await resultRows(publicId);
    expect(results).toHaveLength(1);
    expect(results[0]?.duration_seconds).toBeNull();
    const html = await (await fetchApp(page)).text();
    expect(html).toContain("Ingen tid angiven");
    const pdf = latin1(
      await (await fetchApp(`/anmalan/${publicId}/diplom.pdf?token=${token}`)).arrayBuffer(),
    );
    expect(pdf).toContain(hexOf("Ingen tid angiven", "bold"));
  });

  it("re-renders the page with an error for an invalid time and stores nothing", async () => {
    const { publicId, token } = await register();
    const res = await finish(publicId, { token, hours: '<b>"x', minutes: "" });
    expect(res.status).toBe(422);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const html = await res.text();
    expect(html).toContain("Ange sluttiden med siffror");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("&lt;b&gt;&quot;x");
    expect(html).not.toContain('<b>"x');
    expect((await resultRows(publicId)).results).toHaveLength(0);
  });

  it("refuses wrong tokens, other people's tokens and cross-site posts", async () => {
    const a = await register("Anna");
    const b = await register("Bertil");
    for (const token of ["", "x".repeat(43), b.token]) {
      const res = await finish(a.publicId, { token, hours: "1", minutes: "0" });
      expect(res.status).toBe(404);
      expect(await res.text()).toContain("Anmälan hittades inte");
    }
    const crossSite = await finish(
      a.publicId,
      { token: a.token, hours: "1", minutes: "0" },
      { Origin: "https://evil.example" },
    );
    expect(crossSite.status).toBe(403);
    expect((await resultRows(a.publicId)).results).toHaveLength(0);
  });

  it("refuses a finish before the race has started", async () => {
    await setRaceDates("2099-01-01", "2099-12-31");
    const { page, publicId, token } = await register();
    const html = await (await fetchApp(page)).text();
    expect(html).toContain("Loppet startar 1 januari 2099");
    expect(html).not.toContain(`action="/anmalan/${publicId}/malgang"`);
    const res = await finish(publicId, { token, hours: "1", minutes: "0" });
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Loppet har inte startat än");
    expect((await resultRows(publicId)).results).toHaveLength(0);
    expect((await fetchApp(`/anmalan/${publicId}/diplom.pdf?token=${token}`)).status).toBe(404);
  });

  it("gives everyone a 'Pågående' diploma once the race is over, and accepts late finishes", async () => {
    const { page, publicId, token } = await register();
    await setRaceDates("2000-01-01", "2000-01-02");
    const html = await (await fetchApp(page)).text();
    expect(html).toContain(`/anmalan/${publicId}/diplom.pdf?token=${token}`);
    expect(html).toContain("du ligger kvar");
    expect(html).toContain("även nu i efterhand");
    const pdf = latin1(
      await (await fetchApp(`/anmalan/${publicId}/diplom.pdf?token=${token}`)).arrayBuffer(),
    );
    expect(pdf).toContain(hexOf("befinner sig fortfarande i", "regular"));
    expect(pdf).toContain(hexOf("Pågående", "bold"));
    expect(pdf).toContain(hexOf("Ej fastställd", "bold"));

    expect((await finish(publicId, { token, hours: "", minutes: "45" })).status).toBe(303);
    expect((await resultRows(publicId)).results[0]?.duration_seconds).toBe(2700);
  });

  it("deletes the result together with the registration", async () => {
    const { publicId, token } = await register();
    await finish(publicId, { token, hours: "1", minutes: "0" });
    const res = await fetchApp(`/anmalan/${publicId}/radera`, post({ token, confirm: "ja" }));
    expect(res.status).toBe(200);
    const left = await env.DB.prepare(
      "SELECT count(*) AS n FROM results WHERE registration_id IS NOT NULL",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });

  it("purges results with expired registrations but keeps the historical archive", async () => {
    const { publicId, token } = await register();
    await finish(publicId, { token, hours: "1", minutes: "0" });
    await setRaceDates("2000-01-01", "2000-01-02");
    const before = await env.DB.prepare(
      "SELECT count(*) AS n FROM results WHERE registration_id IS NULL",
    ).first<{ n: number }>();
    expect(await purgeExpiredRegistrations(env.DB, "2000-06-01", 90)).toBe(1);
    const after = await env.DB.prepare(
      "SELECT sum(registration_id IS NULL) AS hist, sum(registration_id IS NOT NULL) AS reg FROM results",
    ).first<{ hist: number; reg: number }>();
    expect(after?.reg ?? 0).toBe(0);
    expect(after?.hist).toBe(before?.n);
  });
});

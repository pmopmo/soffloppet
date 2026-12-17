import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { runSeed } from "./helpers";

const EVENT_ID = "evt_mellandagsvilan_2026";

describe("D1 schema and seed (local D1)", () => {
  it("seeds Mellandagsvilan 2026 with the expected dates and status", async () => {
    const event = await env.DB.prepare("SELECT * FROM events WHERE slug = ?1")
      .bind("mellandagsvilan-2026")
      .first<{ title: string; starts_on: string; ends_on: string; status: string; year: number }>();
    expect(event).toMatchObject({
      title: "Mellandagsvilan 2026",
      starts_on: "2026-12-26",
      ends_on: "2026-12-31",
      status: "open",
      year: 2026,
    });
  });

  it("seeds the four race classes from docs/01 in order", async () => {
    const { results } = await env.DB.prepare(
      "SELECT label FROM race_classes WHERE event_id = ?1 ORDER BY sort_order",
    )
      .bind(EVENT_ID)
      .all<{ label: string }>();
    expect(results.map((r) => r.label)).toEqual([
      "Soffmotionär",
      "Soffelit",
      "Ultravila",
      "Sofflocket Extreme",
    ]);
  });

  it("creates a bib counter starting at 1", async () => {
    const row = await env.DB.prepare("SELECT next_bib FROM bib_counters WHERE event_id = ?1")
      .bind(EVENT_ID)
      .first<{ next_bib: number }>();
    expect(row?.next_bib).toBe(1);
  });

  it("can re-run the seed without duplicating or resetting data", async () => {
    await env.DB.prepare("UPDATE bib_counters SET next_bib = 42 WHERE event_id = ?1")
      .bind(EVENT_ID)
      .run();
    await runSeed();
    const counts = await env.DB.prepare(
      `SELECT (SELECT count(*) FROM events WHERE kind = 'race') AS races,
              (SELECT count(*) FROM events WHERE kind = 'historical') AS historical,
              (SELECT count(*) FROM results) AS results,
              (SELECT count(*) FROM images) AS images,
              (SELECT count(*) FROM participants) AS participants,
              (SELECT count(*) FROM race_classes) AS classes,
              (SELECT next_bib FROM bib_counters WHERE event_id = ?1) AS next_bib`,
    )
      .bind(EVENT_ID)
      .first();
    expect(counts).toEqual({
      races: 1,
      historical: 32,
      results: 32,
      images: 32,
      participants: 32,
      classes: 4,
      next_bib: 42,
    });
  });

  it("rejects invalid slugs, statuses and date ranges", async () => {
    const insert = (slug: string, status: string, start: string, end: string) =>
      env.DB.prepare(
        `INSERT INTO events (id, slug, title, year, starts_on, ends_on, status)
         VALUES (?1, ?2, 'Test', 2027, ?3, ?4, ?5)`,
      )
        .bind(`evt_${crypto.randomUUID()}`, slug, start, end, status)
        .run();
    await expect(insert("Bad Slug", "open", "2027-03-01", "2027-03-02")).rejects.toThrow(/CHECK/);
    await expect(insert("ok-slug", "live", "2027-03-01", "2027-03-02")).rejects.toThrow(/CHECK/);
    await expect(insert("ok-slug", "open", "2027-03-05", "2027-03-01")).rejects.toThrow(/CHECK/);
    await expect(insert("ok-slug", "open", "2027-3-1", "2027-03-02")).rejects.toThrow(/CHECK/);
    await expect(insert("vårslöheten-2027", "draft", "2027-03-01", "2027-03-02")).rejects.toThrow(
      /CHECK/,
    );
    await expect(
      insert("varsloheten-2027", "draft", "2027-03-01", "2027-03-31"),
    ).resolves.toBeTruthy();
  });

  it("enforces unique bib numbers and idempotency keys per event", async () => {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO participants (id, display_name) VALUES ('p1', 'Åsa Öberg')"),
      env.DB.prepare("INSERT INTO participants (id, display_name) VALUES ('p2', 'Åsa Öberg')"),
    ]);
    const register = (id: string, participant: string, bib: number, key: string) =>
      env.DB.prepare(
        `INSERT INTO registrations
           (id, event_id, participant_id, race_class_id, bib_number, public_id, access_token_hash, idempotency_key)
         VALUES (?1, ?2, ?3, 'rc_mv26_elit', ?4, ?1, 'hash-' || ?1, ?5)`,
      )
        .bind(id, EVENT_ID, participant, bib, key)
        .run();
    await register("r1", "p1", 1, "k1");
    await expect(register("r2", "p2", 1, "k2")).rejects.toThrow(/UNIQUE/);
    await expect(register("r3", "p2", 2, "k1")).rejects.toThrow(/UNIQUE/);
    // Same name, different person: allowed (spec §4: never merge people by name).
    await expect(register("r4", "p2", 2, "k2")).resolves.toBeTruthy();
  });

  it("rolls back a whole D1 batch when one statement fails", async () => {
    // The bib allocation in stage 2 relies on this: counter increment and insert are atomic.
    await expect(
      env.DB.batch([
        env.DB.prepare("UPDATE bib_counters SET next_bib = next_bib + 1 WHERE event_id = ?1").bind(
          EVENT_ID,
        ),
        env.DB.prepare("INSERT INTO events (id) VALUES ('incomplete')"),
      ]),
    ).rejects.toThrow();
    const row = await env.DB.prepare("SELECT next_bib FROM bib_counters WHERE event_id = ?1")
      .bind(EVENT_ID)
      .first<{ next_bib: number }>();
    expect(row?.next_bib).toBe(1);
  });
});

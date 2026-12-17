import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import descriptionsJson from "../../content/historiska-lopp/bildbeskrivningar.json";
import archive from "../../content/historiska-lopp/soffloppet.json";
import {
  type ArchiveEntry,
  buildHistoricalSeedSql,
  type ImageDescriptions,
  parseArchiveDate,
  slugify,
} from "../scripts/historical-seed";
import committedSql from "../seed/historiska-lopp.sql?raw";
import { imageAltText } from "../src/domain/images";

const entries = archive as ArchiveEntry[];
const descriptions = descriptionsJson as ImageDescriptions;

interface ArchiveRow {
  source_ref: string;
  slug: string;
  title: string;
  kind: string;
  status: string;
  year: number;
  starts_on: string;
  ends_on: string;
  date_precision: string;
  date_label: string;
  retroactive: number;
  fictional: number;
  participant: string;
  result_status: string;
  duration_seconds: number | null;
  report: string;
  local_path: string;
  credit: string;
  license: string;
  license_url: string | null;
  source_url: string;
  review_status: string;
  medium: string | null;
  description: string | null;
}

async function loadArchive(): Promise<ArchiveRow[]> {
  const { results } = await env.DB.prepare(
    `SELECT e.source_ref, e.slug, e.title, e.kind, e.status, e.year, e.starts_on, e.ends_on,
            e.date_precision, e.date_label, e.retroactive, e.fictional,
            p.display_name AS participant, r.status AS result_status, r.duration_seconds, r.report,
            i.local_path, i.credit, i.license, i.license_url, i.source_url, i.review_status,
            i.medium, i.description
     FROM events e
     JOIN results r ON r.event_id = e.id
     JOIN participants p ON p.id = r.participant_id
     JOIN images i ON i.id = e.image_id
     WHERE e.kind = 'historical'
     ORDER BY e.source_ref`,
  ).all<ArchiveRow>();
  return results;
}

describe("historical races seed (content/historiska-lopp)", () => {
  it("is up to date with soffloppet.json (run `npm run seed:generate` if this fails)", () => {
    expect(committedSql).toBe(buildHistoricalSeedSql(entries, descriptions));
  });

  it("stores all 32 entries as closed, retroactive, fictional historical events", async () => {
    const rows = await loadArchive();
    expect(rows).toHaveLength(32);
    expect(rows.map((r) => r.source_ref)).toEqual(entries.map((e) => e.id).sort());
    for (const r of rows) {
      expect(r).toMatchObject({
        kind: "historical",
        status: "closed",
        retroactive: 1,
        fictional: 1,
      });
    }
  });

  it("round-trips every text field exactly, including Swedish and typographic characters", async () => {
    const rows = new Map((await loadArchive()).map((r) => [r.source_ref, r]));
    for (const e of entries) {
      const r = rows.get(e.id);
      expect(r, e.id).toBeDefined();
      expect(r).toMatchObject({
        title: e.title,
        participant: e.participant,
        report: e.report,
        date_label: e.date,
        credit: e.credit,
        license: e.license,
        license_url: e.license_url,
        source_url: e.source,
        local_path: `historiska-lopp/${e.image_local}`,
      });
    }
    const all = [...rows.values()];
    expect(all.find((r) => r.source_ref === "arkiv-026")?.participant).toBe(
      "Lauri ”Tahko” Pihkala",
    );
    expect(all.find((r) => r.source_ref === "arkiv-020")?.participant).toBe("Maud d’Orby");
    expect(all.some((r) => /[åäöÅÄÖ]/.test(r.title))).toBe(true);
    // The longest title (36 characters) is stored and slugged intact.
    expect(all.find((r) => r.source_ref === "arkiv-014")).toMatchObject({
      title: "Fallet med den försvunna mellantiden",
      slug: "fallet-med-den-forsvunna-mellantiden-1892",
    });
  });

  it("has results without a finishing time", async () => {
    const rows = await loadArchive();
    expect(rows.every((r) => r.duration_seconds === null && r.result_status === "finished")).toBe(
      true,
    );
  });

  it("keeps people with the same name as separate participants", async () => {
    const { results } = await env.DB.prepare(
      "SELECT id FROM participants WHERE display_name = 'Damen i blått'",
    ).all();
    expect(results).toHaveLength(2);
  });

  it("stores fuzzy dates as sortable bounds plus a precision", async () => {
    const byRef = new Map((await loadArchive()).map((r) => [r.source_ref, r]));
    const bounds = (ref: string) => {
      const r = byRef.get(ref);
      return [r?.starts_on, r?.ends_on, r?.date_precision, r?.date_label];
    };
    expect(bounds("arkiv-005")).toEqual(["1870-11-29", "1870-11-29", "day", "29 november 1870"]);
    expect(bounds("arkiv-014")).toEqual(["1892-01-01", "1892-01-31", "month", "Januari 1892"]);
    expect(bounds("arkiv-004")).toEqual(["1858-06-01", "1858-08-31", "season", "Sommaren 1858"]);
    expect(bounds("arkiv-001")).toEqual(["1800-01-01", "1800-12-31", "year", "1800"]);
    expect(bounds("arkiv-020")).toEqual(["1910-01-01", "1917-12-31", "year", "1910–1917"]);
    expect(bounds("arkiv-009")).toEqual([
      "1879-01-01",
      "1879-12-31",
      "approximate",
      "Omkring 1879",
    ]);
    expect(bounds("arkiv-025")).toEqual([
      "1923-01-01",
      "1924-12-31",
      "approximate",
      "1923 eller 1924",
    ]);
    const ordered = await env.DB.prepare(
      "SELECT source_ref FROM events WHERE kind = 'historical' ORDER BY starts_on LIMIT 1",
    ).first<{ source_ref: string }>();
    expect(ordered?.source_ref).toBe("arkiv-001");
  });

  it("records image licences and flags the one that needs the owner's check", async () => {
    const rows = await loadArchive();
    const count = (l: string) => rows.filter((r) => r.license === l).length;
    expect(count("Public domain")).toBe(25);
    expect(count("CC0")).toBe(1);
    expect(count("CC BY 4.0")).toBe(1);
    expect(count("CC BY-SA 4.0")).toBe(3);
    expect(count("CC BY-SA 2.0")).toBe(1);
    expect(
      rows.filter((r) => r.review_status === "needs_owner_check").map((r) => r.source_ref),
    ).toEqual(["arkiv-027"]);
    expect(rows.every((r) => r.source_url.startsWith("https://commons.wikimedia.org/"))).toBe(true);
  });

  it("never features historical events on the home page or opens them for registration", async () => {
    await env.DB.prepare("UPDATE events SET status = 'draft' WHERE kind = 'race'").run();
    const body = await (await exports.default.fetch("http://127.0.0.1:8787/")).text();
    expect(body).toContain("Inga lopp just nu");
    expect(body).not.toContain("Kuddbytet");
    await expect(
      env.DB.prepare("UPDATE events SET status = 'open' WHERE source_ref = 'arkiv-001'").run(),
    ).rejects.toThrow(/CHECK/);
  });
});

describe("image alt texts", () => {
  it("has a medium and a description for every image, of a screen-reader-friendly length", async () => {
    const rows = await loadArchive();
    for (const r of rows) {
      expect(r.medium, r.source_ref).toBeTruthy();
      expect(r.description, r.source_ref).toBeTruthy();
      const number = Number(r.source_ref.slice("arkiv-".length));
      const alt = imageAltText(
        { medium: r.medium ?? "", description: r.description ?? "", credit: r.credit },
        r.date_label,
        { number, title: r.title, participant: r.participant },
      );
      expect(alt.length, `${r.source_ref}: ${alt}`).toBeLessThanOrEqual(350);
      // The pretend race comes first and is explicitly marked as made up.
      expect(
        alt.startsWith(
          `Påhittat lopp ${String(number).padStart(2, "0")}, ”${r.title}”, med ${r.participant}. `,
        ),
      ).toBe(true);
      // The report is in the visible caption; it must not be read twice.
      expect(alt).not.toContain(r.report);
      expect(alt).not.toContain("http");
      expect(alt).not.toContain(r.license === "Public domain" ? "Public domain" : r.license);
    }
  });

  it("composes the pretend race, then type, date and credit, then the description", () => {
    expect(
      imageAltText(
        { medium: "Målning", credit: "Jacques-Louis David", description: "Madame Récamier vilar" },
        "1800",
        { number: 1, title: "Paris Open", participant: "Madame Récamier" },
      ),
    ).toBe(
      "Påhittat lopp 01, ”Paris Open”, med Madame Récamier. Målning, 1800, Jacques-Louis David. Madame Récamier vilar.",
    );
    expect(
      imageAltText(
        { medium: "Målning", credit: "Jacques-Louis David", description: "Madame Récamier vilar" },
        "1800",
      ),
    ).toBe("Målning, 1800, Jacques-Louis David. Madame Récamier vilar.");
    expect(imageAltText({ medium: "Fotografi", credit: "X", description: "Y." }, "Mars 1967")).toBe(
      "Fotografi, mars 1967, X. Y.",
    );
  });

  it("refuses to generate the seed when a description is missing or unknown", () => {
    const { "arkiv-005": _missing, ...withoutOne } = descriptions;
    expect(() => buildHistoricalSeedSql(entries, withoutOne)).toThrow(
      /arkiv-005: missing image description/,
    );
    expect(() =>
      buildHistoricalSeedSql(entries, {
        ...descriptions,
        "arkiv-999": { medium: "x", description: "y" },
      }),
    ).toThrow(/unknown id/);
  });
});

describe("archive date parser and slugs", () => {
  it("rejects dates it does not understand instead of guessing", () => {
    expect(() => parseArchiveDate("Tidigt 1900-tal")).toThrow(/Unrecognised/);
    expect(() => parseArchiveDate("31 smörsdag 1900")).toThrow(/Unrecognised/);
  });

  it("refuses entries whose date disagrees with year_start/year_end", () => {
    const [first] = entries;
    if (!first) throw new Error("archive is empty");
    expect(() =>
      buildHistoricalSeedSql([{ ...first, year_end: 1801 }], {
        [first.id]: descriptions[first.id] ?? "",
      }),
    ).toThrow(/disagrees/);
  });

  it("makes ASCII slugs from Swedish titles", () => {
    expect(slugify("Lagtävlingen på Camp Roosevelt", 1943)).toBe(
      "lagtavlingen-pa-camp-roosevelt-1943",
    );
    expect(slugify("Dött lopp", 1898)).toBe("dott-lopp-1898");
  });
});

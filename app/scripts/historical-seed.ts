// Converts content/historiska-lopp/soffloppet.json into seed SQL. Pure (no I/O), so both the
// CLI (generate-historical-seed.mjs) and the tests use it. Only erasable TypeScript syntax:
// Node runs this file directly with type stripping.

export interface ArchiveEntry {
  id: string;
  date: string;
  year_start: number;
  year_end: number;
  title: string;
  participant: string;
  report: string;
  retroactive: boolean;
  fictional: boolean;
  duration_seconds: number | null;
  credit: string;
  license: string;
  license_url: string | null;
  source: string;
  image: string;
  image_local: string;
}

/** Contents of content/historiska-lopp/bildbeskrivningar.json ("_om" is a note, not an entry). */
export type ImageDescriptions = Record<string, { medium: string; description: string } | string>;

export type DatePrecision = "day" | "month" | "season" | "year" | "approximate";

export interface ParsedDate {
  startsOn: string;
  endsOn: string;
  precision: DatePrecision;
}

const MONTHS = [
  "januari",
  "februari",
  "mars",
  "april",
  "maj",
  "juni",
  "juli",
  "augusti",
  "september",
  "oktober",
  "november",
  "december",
];

/** Licences we know allow publication with attribution. Anything else needs the owner's check. */
const KNOWN_LICENSES = /^(Public domain|CC0|CC BY(-SA)? \d\.\d)$/;

const pad = (n: number) => String(n).padStart(2, "0");
const lastDayOfMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Parses the archive's free-text Swedish dates into sortable bounds plus a precision. */
export function parseArchiveDate(text: string): ParsedDate {
  const t = text.trim();
  let m = /^(\d{1,2}) ([a-zåäö]+) (\d{4})$/.exec(t);
  if (m) {
    const month = MONTHS.indexOf(m[2] ?? "") + 1;
    if (month > 0) {
      const iso = `${m[3]}-${pad(month)}-${pad(Number(m[1]))}`;
      return { startsOn: iso, endsOn: iso, precision: "day" };
    }
  }
  m = /^([A-ZÅÄÖ][a-zåäö]+) (\d{4})$/.exec(t);
  if (m) {
    const month = MONTHS.indexOf((m[1] ?? "").toLowerCase()) + 1;
    const year = Number(m[2]);
    if (month > 0) {
      return {
        startsOn: `${year}-${pad(month)}-01`,
        endsOn: `${year}-${pad(month)}-${pad(lastDayOfMonth(year, month))}`,
        precision: "month",
      };
    }
  }
  m = /^Sommaren (\d{4})$/.exec(t);
  if (m) return { startsOn: `${m[1]}-06-01`, endsOn: `${m[1]}-08-31`, precision: "season" };
  m = /^(\d{4})$/.exec(t);
  if (m) return { startsOn: `${m[1]}-01-01`, endsOn: `${m[1]}-12-31`, precision: "year" };
  m = /^(\d{4})–(\d{4})$/.exec(t);
  if (m) return { startsOn: `${m[1]}-01-01`, endsOn: `${m[2]}-12-31`, precision: "year" };
  m = /^Omkring (\d{4})$/.exec(t);
  if (m) return { startsOn: `${m[1]}-01-01`, endsOn: `${m[1]}-12-31`, precision: "approximate" };
  m = /^(\d{4}) eller (\d{4})$/.exec(t);
  if (m) return { startsOn: `${m[1]}-01-01`, endsOn: `${m[2]}-12-31`, precision: "approximate" };
  throw new Error(`Unrecognised archive date: "${text}"`);
}

/** 'Fallet med den försvunna mellantiden', 1892 -> 'fallet-med-den-forsvunna-mellantiden-1892' */
export function slugify(title: string, year: number): string {
  const base = title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base}-${year}`;
}

const sql = (value: string | number | null): string =>
  value === null
    ? "NULL"
    : typeof value === "number"
      ? String(value)
      : `'${value.replace(/'/g, "''")}'`;

function describe(descriptions: ImageDescriptions, id: string) {
  const d = descriptions[id];
  if (typeof d !== "object" || !d.medium?.trim() || !d.description?.trim()) {
    throw new Error(`${id}: missing image description (bildbeskrivningar.json)`);
  }
  return d;
}

function validate(entries: ArchiveEntry[], descriptions: ImageDescriptions): void {
  const ids = new Set(entries.map((e) => e.id));
  for (const key of Object.keys(descriptions)) {
    if (!key.startsWith("_") && !ids.has(key))
      throw new Error(`Description for unknown id: ${key}`);
  }
  const seen = new Set<string>();
  for (const e of entries) {
    if (!/^arkiv-\d{3}$/.test(e.id)) throw new Error(`Bad id: ${e.id}`);
    if (seen.has(e.id)) throw new Error(`Duplicate id: ${e.id}`);
    seen.add(e.id);
    const d = parseArchiveDate(e.date);
    if (
      Number(d.startsOn.slice(0, 4)) !== e.year_start ||
      Number(d.endsOn.slice(0, 4)) !== e.year_end
    ) {
      throw new Error(`${e.id}: date "${e.date}" disagrees with year_start/year_end`);
    }
    if (!e.fictional) throw new Error(`${e.id}: only fictional entries may be imported`);
    if (!e.image_local.startsWith("bilder/")) throw new Error(`${e.id}: unexpected image path`);
    describe(descriptions, e.id);
  }
}

/** Builds idempotent seed SQL (INSERT OR IGNORE) for all archive entries. */
export function buildHistoricalSeedSql(
  entries: ArchiveEntry[],
  descriptions: ImageDescriptions,
): string {
  validate(entries, descriptions);
  const num = (e: ArchiveEntry) => e.id.slice("arkiv-".length);
  const images: string[] = [];
  const events: string[] = [];
  const participants: string[] = [];
  const results: string[] = [];
  for (const e of entries) {
    const n = num(e);
    const d = parseArchiveDate(e.date);
    const review = KNOWN_LICENSES.test(e.license) ? "ok" : "needs_owner_check";
    const { medium, description } = describe(descriptions, e.id);
    images.push(
      `(${[
        sql(`img_arkiv_${n}`),
        sql(`historiska-lopp/${e.image_local}`),
        sql(e.credit),
        sql(e.license),
        sql(e.license_url),
        sql(e.source),
        sql(e.image),
        sql(medium.trim()),
        sql(description.trim()),
        sql(review),
      ].join(", ")})`,
    );
    events.push(
      `(${[
        sql(`evt_arkiv_${n}`),
        sql(slugify(e.title, e.year_start)),
        sql(e.title),
        sql("historical"),
        sql(e.year_start),
        sql(d.startsOn),
        sql(d.endsOn),
        sql(d.precision),
        sql(e.date),
        sql("closed"),
        sql(e.retroactive ? 1 : 0),
        sql(e.fictional ? 1 : 0),
        sql(`img_arkiv_${n}`),
        sql(e.id),
      ].join(", ")})`,
    );
    // One participant per entry, even when names repeat ('Damen i blått'): never merge by name.
    participants.push(`(${sql(`par_arkiv_${n}`)}, ${sql(e.participant)})`);
    results.push(
      `(${[
        sql(`res_arkiv_${n}`),
        sql(`evt_arkiv_${n}`),
        sql(`par_arkiv_${n}`),
        sql("finished"),
        sql(e.duration_seconds),
        sql(e.report),
      ].join(", ")})`,
    );
  }
  const block = (rows: string[]) => rows.map((r) => `  ${r}`).join(",\n");
  return `-- GENERATED by scripts/generate-historical-seed.mjs from content/historiska-lopp/
-- soffloppet.json + bildbeskrivningar.json. Do not edit by hand; re-run \`npm run seed:generate\`.
-- ${entries.length} historical races "approved retroactively" (1800–1967). All are fictional.
-- Safe to re-run: existing rows are left alone.

INSERT OR IGNORE INTO images (id, local_path, credit, license, license_url, source_url, original_url, medium, description, review_status) VALUES
${block(images)};

INSERT OR IGNORE INTO events (id, slug, title, kind, year, starts_on, ends_on, date_precision, date_label, status, retroactive, fictional, image_id, source_ref) VALUES
${block(events)};

INSERT OR IGNORE INTO participants (id, display_name) VALUES
${block(participants)};

INSERT OR IGNORE INTO results (id, event_id, participant_id, status, duration_seconds, report) VALUES
${block(results)};
`;
}

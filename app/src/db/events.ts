import type { DatePrecision, EventKind, EventStatus, RaceClass, RaceEvent } from "../domain/events";

interface EventRow {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  year: number;
  description: string;
  starts_on: string;
  ends_on: string;
  date_precision: DatePrecision;
  date_label: string | null;
  status: EventStatus;
}

interface RaceClassRow {
  id: string;
  code: string;
  label: string;
  description: string;
}

const EVENT_COLUMNS =
  "id, slug, title, kind, year, description, starts_on, ends_on, date_precision, date_label, status";

function toEvent(row: EventRow): RaceEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    year: row.year,
    description: row.description,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    datePrecision: row.date_precision,
    dateLabel: row.date_label,
    status: row.status,
  };
}

/**
 * The event to feature on the home page: the next one that hasn't ended yet,
 * otherwise the most recently ended one. Drafts and historical archive entries are never returned.
 */
export async function getFeaturedEvent(db: D1Database, today: string): Promise<RaceEvent | null> {
  const upcoming = await db
    .prepare(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE kind = 'race' AND status != 'draft' AND ends_on >= ?1
       ORDER BY starts_on ASC LIMIT 1`,
    )
    .bind(today)
    .first<EventRow>();
  if (upcoming) return toEvent(upcoming);
  const latest = await db
    .prepare(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE kind = 'race' AND status != 'draft'
       ORDER BY ends_on DESC LIMIT 1`,
    )
    .first<EventRow>();
  return latest ? toEvent(latest) : null;
}

export async function listRaceClasses(db: D1Database, eventId: string): Promise<RaceClass[]> {
  const { results } = await db
    .prepare(
      `SELECT id, code, label, description FROM race_classes
       WHERE event_id = ?1 ORDER BY sort_order, label`,
    )
    .bind(eventId)
    .all<RaceClassRow>();
  return results.map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    description: r.description,
  }));
}

/** A publicly visible race by slug. Drafts and historical entries are not returned. */
export async function getPublicRaceBySlug(db: D1Database, slug: string): Promise<RaceEvent | null> {
  const row = await db
    .prepare(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE slug = ?1 AND kind = 'race' AND status != 'draft'`,
    )
    .bind(slug)
    .first<EventRow>();
  return row ? toEvent(row) : null;
}

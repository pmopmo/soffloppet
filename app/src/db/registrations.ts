import type { Style, ValidRegistration } from "../domain/registration";
import { generateId, generatePublicId, sha256Hex } from "../domain/tokens";

export interface RegistrationView {
  id: string;
  participantId: string;
  publicId: string;
  accessTokenHash: string;
  bibNumber: number;
  displayName: string;
  raceClassLabel: string;
  style: Style | null;
  greeting: string | null;
  createdAt: string;
  eventTitle: string;
  eventSlug: string;
  eventStartsOn: string;
  eventEndsOn: string;
  eventDateLabel: string | null;
  /** null until the participant reports a finish (shown as "Pågående"). */
  result: { status: "ongoing" | "finished"; durationSeconds: number | null } | null;
}

interface RegistrationViewRow {
  id: string;
  participant_id: string;
  public_id: string;
  access_token_hash: string;
  bib_number: number;
  display_name: string;
  race_class_label: string;
  style: Style | null;
  gift_recipient_name: string | null;
  created_at: string;
  event_title: string;
  event_slug: string;
  starts_on: string;
  ends_on: string;
  date_label: string | null;
  result_status: "ongoing" | "finished" | null;
  duration_seconds: number | null;
}

const VIEW_SELECT = `
  SELECT r.id, r.participant_id, r.public_id, r.access_token_hash, r.bib_number, r.style, r.gift_recipient_name,
         r.created_at, p.display_name, rc.label AS race_class_label,
         e.title AS event_title, e.slug AS event_slug, e.starts_on, e.ends_on, e.date_label,
         s.status AS result_status, s.duration_seconds
  FROM registrations r
  JOIN participants p ON p.id = r.participant_id
  JOIN race_classes rc ON rc.id = r.race_class_id
  JOIN events e ON e.id = r.event_id
  LEFT JOIN results s ON s.registration_id = r.id`;

function toView(row: RegistrationViewRow): RegistrationView {
  return {
    id: row.id,
    participantId: row.participant_id,
    publicId: row.public_id,
    accessTokenHash: row.access_token_hash,
    bibNumber: row.bib_number,
    displayName: row.display_name,
    raceClassLabel: row.race_class_label,
    style: row.style,
    greeting: row.gift_recipient_name,
    createdAt: row.created_at,
    eventTitle: row.event_title,
    eventSlug: row.event_slug,
    eventStartsOn: row.starts_on,
    eventEndsOn: row.ends_on,
    eventDateLabel: row.date_label,
    result: row.result_status
      ? { status: row.result_status, durationSeconds: row.duration_seconds }
      : null,
  };
}

/** Active (not cancelled) registration by its public ID, or null. */
export async function findRegistrationByPublicId(
  db: D1Database,
  publicId: string,
): Promise<RegistrationView | null> {
  const row = await db
    .prepare(`${VIEW_SELECT} WHERE r.public_id = ?1 AND r.cancelled_at IS NULL`)
    .bind(publicId)
    .first<RegistrationViewRow>();
  return row ? toView(row) : null;
}

async function findPublicIdByKey(
  db: D1Database,
  eventId: string,
  idempotencyKey: string,
): Promise<string | null> {
  const row = await db
    .prepare("SELECT public_id FROM registrations WHERE event_id = ?1 AND idempotency_key = ?2")
    .bind(eventId, idempotencyKey)
    .first<{ public_id: string }>();
  return row?.public_id ?? null;
}

export interface CreateResult {
  publicId: string;
  /** false when this was a repeated submission of the same form. */
  created: boolean;
}

/**
 * Creates participant + registration and allocates the next bib number atomically.
 *
 * All statements run in ONE D1 batch, which D1 executes as a single SQLite transaction
 * (all or nothing). The counter row is incremented and read back inside that transaction,
 * and D1 has a single writer, so concurrent registrations can never get the same number.
 * UNIQUE(event_id, bib_number) is a second line of defence.
 *
 * Idempotency: the form's random token is the access token, and its hash is also the
 * idempotency key. Submitting the same form again finds the existing registration (and the
 * whole batch rolls back if two identical submissions race), so the visitor always ends up
 * at the same private link and no bib number is used twice or wasted.
 */
export async function createRegistration(
  db: D1Database,
  eventId: string,
  reg: ValidRegistration,
): Promise<CreateResult> {
  const tokenHash = await sha256Hex(reg.token);
  const existing = await findPublicIdByKey(db, eventId, tokenHash);
  if (existing) return { publicId: existing, created: false };

  const participantId = generateId("par");
  const registrationId = generateId("reg");
  const publicId = generatePublicId();
  try {
    await db.batch([
      // Self-healing: an event seeded without a counter still gets one.
      db
        .prepare("INSERT OR IGNORE INTO bib_counters (event_id, next_bib) VALUES (?1, 1)")
        .bind(eventId),
      db
        .prepare("INSERT INTO participants (id, display_name) VALUES (?1, ?2)")
        .bind(participantId, reg.displayName),
      db
        .prepare("UPDATE bib_counters SET next_bib = next_bib + 1 WHERE event_id = ?1")
        .bind(eventId),
      db
        .prepare(
          `INSERT INTO registrations
             (id, event_id, participant_id, race_class_id, style, bib_number, public_id,
              access_token_hash, gift_recipient_name, idempotency_key)
           SELECT ?1, ?2, ?3, ?4, ?5, next_bib - 1, ?6, ?7, ?8, ?7
           FROM bib_counters WHERE event_id = ?2`,
        )
        .bind(
          registrationId,
          eventId,
          participantId,
          reg.raceClass.id,
          reg.style,
          publicId,
          tokenHash,
          reg.greeting,
        ),
    ]);
  } catch (err) {
    // A concurrent identical submission won the race: return its registration.
    const winner = await findPublicIdByKey(db, eventId, tokenHash);
    if (winner) return { publicId: winner, created: false };
    throw err;
  }
  return { publicId, created: true };
}

/**
 * Deletes a registration and its participant for good (spec §5: deletion via the private
 * link). Not a soft delete: the name and greeting are gone from the live database at once,
 * and from Time Travel history after its retention window (7 days on Workers Free).
 * The bib number is not reused: the counter only moves forward.
 */
export async function deleteRegistration(db: D1Database, publicId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT id, participant_id FROM registrations WHERE public_id = ?1")
    .bind(publicId)
    .first<{ id: string; participant_id: string }>();
  if (!row) return false;
  await db.batch([
    db.prepare("DELETE FROM results WHERE registration_id = ?1").bind(row.id),
    db.prepare("DELETE FROM registrations WHERE id = ?1").bind(row.id),
    db
      .prepare(
        `DELETE FROM participants WHERE id = ?1
           AND NOT EXISTS (SELECT 1 FROM registrations WHERE participant_id = ?1)
           AND NOT EXISTS (SELECT 1 FROM results WHERE participant_id = ?1)`,
      )
      .bind(row.participant_id),
  ]);
  return true;
}

/**
 * Retention (privacy page): deletes registrations of races that ended more than
 * `retentionDays` days before `today` (YYYY-MM-DD), plus participants left without any
 * registration or result. Historical archive entries have results but no registrations,
 * so they are never touched. Runs as one transaction. Returns the number of registrations.
 */
export async function purgeExpiredRegistrations(
  db: D1Database,
  today: string,
  retentionDays: number,
): Promise<number> {
  const expired = `SELECT r.id FROM registrations r JOIN events e ON e.id = r.event_id
                   WHERE e.kind = 'race' AND e.ends_on < date(?1, '-' || ?2 || ' days')`;
  const results = await db.batch([
    db
      .prepare(`DELETE FROM results WHERE registration_id IN (${expired})`)
      .bind(today, retentionDays),
    db.prepare(`DELETE FROM registrations WHERE id IN (${expired})`).bind(today, retentionDays),
    db.prepare(
      `DELETE FROM participants
       WHERE NOT EXISTS (SELECT 1 FROM registrations r WHERE r.participant_id = participants.id)
         AND NOT EXISTS (SELECT 1 FROM results s WHERE s.participant_id = participants.id)`,
    ),
  ]);
  return results[1]?.meta.changes ?? 0;
}

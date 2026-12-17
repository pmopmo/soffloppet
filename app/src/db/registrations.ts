import type { Style, ValidRegistration } from "../domain/registration";
import { generateId, generatePublicId, sha256Hex } from "../domain/tokens";

export interface RegistrationView {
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
}

interface RegistrationViewRow {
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
}

const VIEW_SELECT = `
  SELECT r.public_id, r.access_token_hash, r.bib_number, r.style, r.gift_recipient_name,
         r.created_at, p.display_name, rc.label AS race_class_label,
         e.title AS event_title, e.slug AS event_slug, e.starts_on, e.ends_on, e.date_label
  FROM registrations r
  JOIN participants p ON p.id = r.participant_id
  JOIN race_classes rc ON rc.id = r.race_class_id
  JOIN events e ON e.id = r.event_id`;

function toView(row: RegistrationViewRow): RegistrationView {
  return {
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

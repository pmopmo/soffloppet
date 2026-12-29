import { generateId } from "../domain/tokens";

/**
 * Records (or corrects) a self-reported finish for a registration. One result per
 * registration: reporting again only replaces the time. Copies event, participant and class
 * from the registration in the same statement, so a registration deleted in between simply
 * gets no result. Returns false when the registration no longer exists.
 */
export async function reportFinish(
  db: D1Database,
  registrationId: string,
  durationSeconds: number | null,
): Promise<boolean> {
  const res = await db
    .prepare(
      `INSERT INTO results
         (id, event_id, participant_id, registration_id, race_class_id, status, duration_seconds)
       SELECT ?1, r.event_id, r.participant_id, r.id, r.race_class_id, 'finished', ?2
       FROM registrations r WHERE r.id = ?3 AND r.cancelled_at IS NULL
       ON CONFLICT (registration_id) DO UPDATE
         SET status = 'finished', duration_seconds = excluded.duration_seconds`,
    )
    .bind(generateId("res"), durationSeconds, registrationId)
    .run();
  return res.meta.changes > 0;
}

-- Seed: Mellandagsvilan 2026 (docs/01). Safe to re-run: existing rows are left alone.
-- To add a new event, copy this file with new IDs/slug and run it with
-- `wrangler d1 execute DB --local --file seed/<file>.sql` (FR-08, no code change).

INSERT OR IGNORE INTO events (id, slug, title, year, description, starts_on, ends_on, status)
VALUES (
  'evt_mellandagsvilan_2026',
  'mellandagsvilan-2026',
  'Mellandagsvilan 2026',
  2026,
  'Årets mest stillsamma tävling. Distans 0 meter, valfri soffa, start när du känner för det och målgång när du reser dig.',
  '2026-12-26',
  '2026-12-31',
  'open'
);

INSERT OR IGNORE INTO race_classes (id, event_id, code, label, description, sort_order) VALUES
  ('rc_mv26_motionar', 'evt_mellandagsvilan_2026', 'soffmotionar', 'Soffmotionär', 'För den som vill börja försiktigt.', 10),
  ('rc_mv26_elit', 'evt_mellandagsvilan_2026', 'soffelit', 'Soffelit', 'Har vilat på hög nivå i flera år.', 20),
  ('rc_mv26_ultra', 'evt_mellandagsvilan_2026', 'ultravila', 'Ultravila', 'För den verkligt uthållige.', 30),
  ('rc_mv26_extreme', 'evt_mellandagsvilan_2026', 'sofflocket-extreme', 'Sofflocket Extreme', 'Täcke, kudde och fullständig avskildhet.', 40);

INSERT OR IGNORE INTO bib_counters (event_id, next_bib) VALUES ('evt_mellandagsvilan_2026', 1);

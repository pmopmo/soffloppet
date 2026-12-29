-- Seed: Vårslöheten 2027 (docs/01 calendar: March). Safe to re-run: existing rows are left alone.
-- Dates 13–14 March 2027 are a default (owner can change them before the first remote seed).
-- Open for registration from seeding; the home page features it once Mellandagsvilan has ended.

INSERT OR IGNORE INTO events (id, slug, title, year, description, starts_on, ends_on, status)
VALUES (
  'evt_varsloheten_2027',
  'varsloheten-2027',
  'Vårslöheten 2027',
  2027,
  'Vårens första stillasittande. När andra snör på sig löparskorna tar du av dig tofflorna och lägger dig igen. Distans 0 meter, valfri soffa.',
  '2027-03-13',
  '2027-03-14',
  'open'
);

INSERT OR IGNORE INTO race_classes (id, event_id, code, label, description, sort_order) VALUES
  ('rc_vs27_motionar', 'evt_varsloheten_2027', 'soffmotionar', 'Soffmotionär', 'För den som vill börja försiktigt.', 10),
  ('rc_vs27_elit', 'evt_varsloheten_2027', 'soffelit', 'Soffelit', 'Har vilat på hög nivå i flera år.', 20),
  ('rc_vs27_ultra', 'evt_varsloheten_2027', 'ultravila', 'Ultravila', 'För den verkligt uthållige.', 30),
  ('rc_vs27_extreme', 'evt_varsloheten_2027', 'sofflocket-extreme', 'Sofflocket Extreme', 'Täcke, kudde och fullständig avskildhet.', 40);

INSERT OR IGNORE INTO bib_counters (event_id, next_bib) VALUES ('evt_varsloheten_2027', 1);

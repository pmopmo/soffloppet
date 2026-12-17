-- Soffloppet initial schema (spec v0.1 §4).
-- Dates are ISO 8601 text: dates as YYYY-MM-DD, timestamps as UTC 'YYYY-MM-DDTHH:MM:SSZ'.

-- Images with credit and licence (content/historiska-lopp, later diplomas etc.).
-- Wherever an image is shown, credit, licence and a link to source_url must be shown too.
CREATE TABLE images (
  id            TEXT PRIMARY KEY,
  -- Path of the local, downsized copy relative to the repo's content/ folder. Never hotlink.
  local_path    TEXT NOT NULL UNIQUE,
  credit        TEXT NOT NULL CHECK (length(credit) BETWEEN 1 AND 200),
  license       TEXT NOT NULL CHECK (length(license) BETWEEN 1 AND 100),
  -- Where the licence is stated: a licence deed, or the source page for public domain.
  license_url   TEXT CHECK (license_url IS NULL OR license_url LIKE 'https://%'),
  source_url    TEXT NOT NULL CHECK (source_url LIKE 'https://%'),
  -- The remote original, kept for provenance only.
  original_url  TEXT CHECK (original_url IS NULL OR original_url LIKE 'https://%'),
  -- For the alt text (see src/domain/images.ts): what kind of image, and what it shows.
  medium        TEXT CHECK (medium IS NULL OR length(medium) BETWEEN 1 AND 40),
  description   TEXT CHECK (description IS NULL OR length(description) BETWEEN 1 AND 300),
  -- 'needs_owner_check': the owner must confirm the terms before the image is published.
  review_status TEXT NOT NULL DEFAULT 'ok' CHECK (review_status IN ('ok', 'needs_owner_check')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE events (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE CHECK (slug NOT GLOB '*[^a-z0-9-]*' AND length(slug) BETWEEN 1 AND 80),
  title       TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  -- race: a real (fictional) race people can register for.
  -- historical: an archive entry "approved retroactively"; never open for registration.
  kind        TEXT NOT NULL DEFAULT 'race' CHECK (kind IN ('race', 'historical')),
  year        INTEGER NOT NULL CHECK (year BETWEEN 1800 AND 2100),
  description TEXT NOT NULL DEFAULT '',
  -- starts_on/ends_on are the sortable bounds of the date. For fuzzy dates they cover the
  -- whole possible span (e.g. 'Omkring 1879' -> 1879-01-01..1879-12-31), date_precision
  -- says how exact they are, and date_label holds the text to show instead of the range.
  starts_on   TEXT NOT NULL CHECK (date(starts_on) = starts_on),
  ends_on     TEXT NOT NULL CHECK (date(ends_on) = ends_on),
  date_precision TEXT NOT NULL DEFAULT 'day'
                 CHECK (date_precision IN ('day', 'month', 'season', 'year', 'approximate')),
  date_label  TEXT CHECK (date_label IS NULL OR length(date_label) BETWEEN 1 AND 60),
  -- draft: hidden; open: accepts registrations until ends_on; closed: manual override.
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  retroactive INTEGER NOT NULL DEFAULT 0 CHECK (retroactive IN (0, 1)),
  fictional   INTEGER NOT NULL DEFAULT 1 CHECK (fictional IN (0, 1)),
  image_id    TEXT REFERENCES images (id),
  -- Stable ID from an imported source, e.g. 'arkiv-001' from soffloppet.json.
  source_ref  TEXT UNIQUE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (ends_on >= starts_on),
  CHECK (kind = 'race' OR status = 'closed'),
  CHECK (date_precision = 'day' OR date_label IS NOT NULL)
);

CREATE TABLE race_classes (
  id         TEXT PRIMARY KEY,
  event_id   TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  code       TEXT NOT NULL CHECK (code NOT GLOB '*[^a-z0-9-]*' AND length(code) BETWEEN 1 AND 40),
  label      TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (event_id, code)
);

CREATE TABLE participants (
  id           TEXT PRIMARY KEY,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 60),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- One row per event. Bib numbers are allocated by incrementing next_bib inside the
-- same D1 batch (one SQLite transaction) that inserts the registration.
CREATE TABLE bib_counters (
  event_id TEXT PRIMARY KEY REFERENCES events (id) ON DELETE CASCADE,
  next_bib INTEGER NOT NULL DEFAULT 1 CHECK (next_bib >= 1)
);

CREATE TABLE registrations (
  id                  TEXT PRIMARY KEY,
  event_id            TEXT NOT NULL REFERENCES events (id),
  participant_id      TEXT NOT NULL REFERENCES participants (id),
  race_class_id       TEXT NOT NULL REFERENCES race_classes (id),
  -- Optional style from docs/01: klassisk (pinnsoffa) or fristil.
  style               TEXT CHECK (style IN ('klassisk', 'fristil')),
  bib_number          INTEGER NOT NULL CHECK (bib_number >= 1),
  public_id           TEXT NOT NULL UNIQUE,
  access_token_hash   TEXT NOT NULL UNIQUE,
  gift_recipient_name TEXT CHECK (gift_recipient_name IS NULL OR length(gift_recipient_name) BETWEEN 1 AND 60),
  -- Client-supplied key so a repeated POST returns the same registration (§9).
  idempotency_key     TEXT NOT NULL,
  publication_consent INTEGER NOT NULL DEFAULT 0 CHECK (publication_consent IN (0, 1)),
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  cancelled_at        TEXT,
  UNIQUE (event_id, bib_number),
  UNIQUE (event_id, idempotency_key)
);

-- Results. Prepared for later stages (spec §11 stage 5); stage 1 only stores the historical
-- archive here. Finishing time is optional: "Samtliga sluttider saknas".
CREATE TABLE results (
  id               TEXT PRIMARY KEY,
  event_id         TEXT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  participant_id   TEXT NOT NULL REFERENCES participants (id),
  -- NULL for historical entries, which have no registration.
  registration_id  TEXT UNIQUE REFERENCES registrations (id),
  race_class_id    TEXT REFERENCES race_classes (id),
  -- ongoing = "Pågående" (docs/01); finished may still lack a time.
  status           TEXT NOT NULL CHECK (status IN ('ongoing', 'finished')),
  duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  report           TEXT NOT NULL DEFAULT '' CHECK (length(report) <= 500),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (event_id, participant_id)
);

CREATE INDEX results_event ON results (event_id);
CREATE INDEX events_kind_dates ON events (kind, starts_on);
CREATE INDEX registrations_event_created ON registrations (event_id, created_at);
CREATE INDEX registrations_participant ON registrations (participant_id);
CREATE INDEX race_classes_event_sort ON race_classes (event_id, sort_order);

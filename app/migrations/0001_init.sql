-- Soffloppet initial schema (spec v0.1 §4).
-- Dates are ISO 8601 text: dates as YYYY-MM-DD, timestamps as UTC 'YYYY-MM-DDTHH:MM:SSZ'.

CREATE TABLE events (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE CHECK (slug NOT GLOB '*[^a-z0-9-]*' AND length(slug) BETWEEN 1 AND 80),
  title       TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  year        INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  description TEXT NOT NULL DEFAULT '',
  starts_on   TEXT NOT NULL CHECK (date(starts_on) = starts_on),
  ends_on     TEXT NOT NULL CHECK (date(ends_on) = ends_on),
  -- draft: hidden; open: accepts registrations until ends_on; closed: manual override.
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (ends_on >= starts_on)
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

CREATE INDEX registrations_event_created ON registrations (event_id, created_at);
CREATE INDEX registrations_participant ON registrations (participant_id);
CREATE INDEX race_classes_event_sort ON race_classes (event_id, sort_order);

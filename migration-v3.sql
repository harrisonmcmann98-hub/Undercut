-- UNDERCUT v3: unique driver identities. ADDITIVE ONLY and safe to re-run.
-- Nothing in players, daily, race_results, daily_attempts, plays or counts is modified.
CREATE TABLE IF NOT EXISTS usernames(
  norm       TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,  -- lower-cased name: the uniqueness key
  device     TEXT NOT NULL UNIQUE,                       -- one registered name per device
  display    TEXT NOT NULL,                              -- name as the player typed it
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  changed_at TEXT                                        -- NULL until the first rename; drives the cooldown
);

CREATE TABLE IF NOT EXISTS plays(device TEXT,date TEXT,pid INTEGER,name TEXT,PRIMARY KEY(device,date,pid));
CREATE TABLE IF NOT EXISTS counts(date TEXT,pid INTEGER,name TEXT,n INTEGER DEFAULT 0,PRIMARY KEY(date,pid,name));
CREATE TABLE IF NOT EXISTS players(device TEXT PRIMARY KEY,name TEXT,team TEXT);
CREATE TABLE IF NOT EXISTS daily(device TEXT,date TEXT,pts INTEGER,PRIMARY KEY(device,date));

CREATE TABLE IF NOT EXISTS daily_attempts(
  device TEXT NOT NULL, date TEXT NOT NULL, pid INTEGER NOT NULL, name TEXT,
  score INTEGER NOT NULL DEFAULT 0, pct REAL NOT NULL DEFAULT 0, answered INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(device,date,pid)
);

CREATE TABLE IF NOT EXISTS race_results(
  device TEXT NOT NULL, date TEXT NOT NULL, total INTEGER NOT NULL, pos INTEGER NOT NULL,
  fl INTEGER NOT NULL DEFAULT 0, champ_pts INTEGER NOT NULL DEFAULT 0, result_json TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY(device,date)
);

-- v3: unique driver identities (see migration-v3.sql)
CREATE TABLE IF NOT EXISTS usernames(
  norm       TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,
  device     TEXT NOT NULL UNIQUE,
  display    TEXT NOT NULL,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  changed_at TEXT
);


-- v6: recovery codes (hash only; the code itself is shown once and never stored)
CREATE TABLE IF NOT EXISTS recovery(
  device     TEXT NOT NULL PRIMARY KEY,
  code_hash  TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- v6: attempt counter for recovery-code guesses (hashed key, hourly bucket, cleaned automatically)
CREATE TABLE IF NOT EXISTS recovery_tries(
  k    TEXT NOT NULL,
  hour TEXT NOT NULL,
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(k,hour)
);

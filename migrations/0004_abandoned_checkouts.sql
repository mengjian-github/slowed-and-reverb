-- Slowed and Reverb: abandoned-checkout recovery.
-- abandoned_checkouts  one row per visitor whose payment page opened but whose
--                      purchase did not complete; the pricing page offers the
--                      same plan back once, and dismissal resolves the row.
-- The Worker ensures the same DDL at run time (SCHEMA in worker.mjs).

CREATE TABLE IF NOT EXISTS abandoned_checkouts (
  visitor_id TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  period TEXT,
  opened_at TEXT NOT NULL,
  resolved_at TEXT,
  outcome TEXT
);

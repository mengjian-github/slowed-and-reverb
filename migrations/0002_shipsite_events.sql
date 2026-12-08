-- The site's event record (read_plan("owner-accounts.md") "Events"): one row
-- per visit or key action the site reports through its one helper.
-- id          "evt_" + 16 hex
-- name        task_start, task_complete, export, preview_play, limit_reached,
--             checkout, purchase, page_view
-- path        the page the event happened on
-- props       JSON: whatever the moment carries (settings, tier, reason…)
-- occurred_at ISO timestamp of the moment, set by the Worker

CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_events_name ON shipsite_events (name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS shipsite_events_occurred ON shipsite_events (occurred_at DESC);
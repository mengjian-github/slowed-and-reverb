-- The site's event record: what the owner's analytics reads (owner-accounts.md,
-- "Events"). Every row is "evt_" + 16 hex. The page's own events arrive on
-- POST /api/_site/events (task_start, task_complete, export, preview_play,
-- limit_reached, page_view); purchase, refund, checkout_started and
-- checkout_completed are written only by the Worker itself (the Stripe webhook
-- and the checkout redirect), with an "evs_" id.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS shipsite_events_occurred_at ON shipsite_events (occurred_at);
CREATE INDEX IF NOT EXISTS shipsite_events_name ON shipsite_events (name, occurred_at);
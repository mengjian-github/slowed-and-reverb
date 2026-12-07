-- Slowed and Reverb: the site's own tables.
-- visitors        one row per browser that used a tool, export or plan
-- export_usage    exports claimed per visitor per UTC day (the plan ladder)
-- presets         the visitor's saved console settings
-- settings        small server-side scratch (Stripe coupon / promo ids)
-- events          the selling funnel (paywall_shown, cta_click, price_view, first_paid_use)
-- shipsite_contact_messages  the contact form's messages

CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'free',
  plan_id TEXT,
  period TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  current_period_end TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS visitors_customer ON visitors (stripe_customer_id);

CREATE TABLE IF NOT EXISTS export_usage (
  visitor_id TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_id, day)
);

CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  name TEXT NOT NULL,
  settings TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS presets_visitor ON presets (visitor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  visitor_id TEXT,
  name TEXT NOT NULL,
  props TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS events_name ON events (name, created_at DESC);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);
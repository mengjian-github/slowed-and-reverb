-- Slowed and Reverb: local payment orders and durable webhook idempotence.
-- payment_orders is the stable local identity shared by checkout, the direct
-- Stripe webhook and the owner relay. Provider ids are references, never local
-- identities, and are unique when present.
CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  visitor_id TEXT,
  buyer_email TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  checkout_amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  price_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  provider_session_id TEXT,
  provider_customer_id TEXT,
  provider_subscription_id TEXT,
  provider_payment_intent_id TEXT,
  provider_charge_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  paid_amount_cents INTEGER NOT NULL DEFAULT 0,
  refunded_amount_cents INTEGER NOT NULL DEFAULT 0,
  current_period_end TEXT,
  last_subscription_event_at INTEGER NOT NULL DEFAULT 0,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_session ON payment_orders (provider_session_id) WHERE provider_session_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_subscription ON payment_orders (provider_subscription_id) WHERE provider_subscription_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_payment_intent ON payment_orders (provider_payment_intent_id) WHERE provider_payment_intent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_orders_charge ON payment_orders (provider_charge_id);
CREATE INDEX IF NOT EXISTS payment_orders_customer ON payment_orders (provider_customer_id);

-- One receipt per Stripe event id, regardless of whether it arrived at the
-- direct webhook or the relay. A receipt is committed only after all effects.
CREATE TABLE IF NOT EXISTS payment_event_receipts (
  event_id TEXT PRIMARY KEY,
  payload_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  project_id TEXT NOT NULL,
  order_id TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payment_event_receipts_order ON payment_event_receipts (order_id);

-- Refund created and updated events describe the same provider refund. Keeping
-- its provider id prevents two event ids from applying the same refund twice.
CREATE TABLE IF NOT EXISTS payment_refunds (
  provider_refund_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  event_created INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payment_refunds_order ON payment_refunds (order_id);

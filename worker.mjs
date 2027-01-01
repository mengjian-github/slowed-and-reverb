import { createRemoteJWKSet, jwtVerify } from "jose";

// Two platform-owned, read-only modules. They answer /api/_shipsite/*, the
// broker sign-in routes and the signed /api/pay/relay. Both are mounted at the
// top of fetch below, before this Worker's own /api/ routes, and neither
// answers anything outside its own routes — so /api/auth/me, /api/auth/logout
// and /api/pay/webhook keep reaching this site's handlers.
import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { settleTrialTask } from "./backend/trial-task.mjs";

// The site's Worker: the exported pages, the /api routes the site's tool,
// contact form, presets and billing use, and the transport rules (https,
// trailing slash, hashed-asset cache, preview noindex, security headers).
//
// Everything the site stores lives in D1 (binding DB, see wrangler.toml and
// migrations/). Payments are Stripe; the key is chosen by the environment the
// Worker runs in, never by which key happens to be bound.

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function redirect(location, status = 302, extra = {}) {
  return new Response(null, { status, headers: { Location: location, "Cache-Control": "no-store", ...extra } });
}

function isProduction(env) {
  return String(env.SHIPSITE_ENVIRONMENT ?? "").toLowerCase() === "production";
}

function siteOrigin(env, request) {
  // Only production trusts the configured canonical origin. A preview runs on
  // its own deployment host: redirecting back to a configured placeholder host
  // (or the production domain) sends the browser to an origin it cannot reach.
  if (isProduction(env)) {
    const configured = String(env.NEXT_PUBLIC_SITE_URL ?? "").trim();
    if (configured) return configured.replace(/\/+$/, "");
  }
  return new URL(request.url).origin;
}

function stripeKey(env) {
  return isProduction(env)
    ? String(env.PAYMENT_SECRET_KEY ?? "").trim()
    : String(env.PAYMENT_TEST_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? "").trim();
}

function stripeMode(env) {
  const key = stripeKey(env);
  if (/^(sk|rk)_live_/.test(key)) return "live";
  return "test";
}

// ---- the plans the site sells (the pricing contract, one place) ------------

const TIERS = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    period: "month",
    exportsPerDay: 10,
    longestMinutes: 10,
    versionsPerExport: 1,
    bitDepth: 16,
    formats: ["wav"],
    savedPresets: 0,
    commercialLicence: false,
    bothFormats: false,
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 6,
    period: "month",
    introPrice: 1,
    annualPrice: 60,
    exportsPerDay: 200,
    longestMinutes: 30,
    versionsPerExport: 4,
    bitDepth: 24,
    formats: ["wav"],
    savedPresets: 20,
    commercialLicence: true,
    bothFormats: false,
  },
  studio: {
    id: "studio",
    name: "Studio",
    price: 12,
    period: "month",
    annualPrice: 120,
    exportsPerDay: 600,
    longestMinutes: 60,
    versionsPerExport: 4,
    bitDepth: 24,
    formats: ["wav"],
    savedPresets: 100,
    commercialLicence: true,
    bothFormats: true,
  },
};

const PLAN_ROWS = {
  "pro-month": { tierId: "pro", period: "month", amount: 600, interval: "month" },
  "pro-year": { tierId: "pro", period: "year", amount: 6000, interval: "year" },
  "studio-month": { tierId: "studio", period: "month", amount: 1200, interval: "month" },
  "studio-year": { tierId: "studio", period: "year", amount: 12000, interval: "year" },
};

function planRowFor(planId, period) {
  if (!planId) return null;
  let key = String(planId).toLowerCase().replace(/_/g, "-");
  // The pricing page's annual tier ids carry the period in the id itself
  // (?plan=pro-annual, ?plan=studio-annual): they charge the yearly row.
  if (key.endsWith("-annual")) key = `${key.slice(0, -"-annual".length)}-year`;
  // A yearly checkout names its period: ?plan=pro&period=year charges pro-year,
  // never the monthly row.
  if (period === "year" && !key.endsWith("-year")) key = `${key}-year`;
  // A supplied period must be one the pricing contract sells: month or year.
  // Anything else (?period=week) is rejected, never silently charged monthly.
  if (period !== undefined && period !== null && period !== "" &&
      period !== "month" && period !== "year") return null;
  if (PLAN_ROWS[key]) return { key, ...PLAN_ROWS[key] };
  if (key === "pro") return { key: "pro-month", ...PLAN_ROWS["pro-month"] };
  if (key === "studio") return { key: "studio-month", ...PLAN_ROWS["studio-month"] };
  return null;
}

function tierLimits(tierId) {
  const plan = TIERS[tierId] ?? TIERS.free;
  return {
    tier: plan.id,
    exportsPerDay: plan.exportsPerDay,
    longestMinutes: plan.longestMinutes,
    versionsPerExport: plan.versionsPerExport,
    bitDepth: plan.bitDepth,
    formats: plan.formats,
    savedPresets: plan.savedPresets,
    commercial_licence: plan.commercialLicence === true,
    both_formats_in_one_export: plan.bothFormats === true,
  };
}

function plansPayload(env) {
  return {
    mode: stripeMode(env),
    currency: "usd",
    plans: [
      {
        id: "free",
        name: "Free",
        price: 0,
        period: "month",
        ...tierLimits("free"),
        checkout: null,
      },
      {
        id: "pro",
        name: "Pro",
        price: 6,
        period: "month",
        annualPrice: 60,
        introPrice: 1,
        introPeriod: "month",
        ...tierLimits("pro"),
        checkout: "/api/pay/checkout?plan=pro",
        checkoutAnnual: "/api/pay/checkout?plan=pro&period=year",
      },
      {
        id: "studio",
        name: "Studio",
        price: 12,
        period: "month",
        annualPrice: 120,
        ...tierLimits("studio"),
        checkout: "/api/pay/checkout?plan=studio",
        checkoutAnnual: "/api/pay/checkout?plan=studio&period=year",
      },
    ],
  };
}

// ---- D1 helpers ------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function resetsAt() {
  const next = new Date();
  next.setUTCHours(24, 0, 0, 0);
  return next.toISOString();
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

function visitorIdFrom(request) {
  const existing = readCookie(request, "sr_visitor");
  if (existing && /^v_[a-f0-9]{16,}$/.test(existing)) return { id: existing, fresh: false };
  return { id: `v_${crypto.randomUUID().replace(/-/g, "")}`, fresh: true };
}

function visitorCookie(id) {
  return `sr_visitor=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure`;
}

// ---- sign-in: the site's own Google client ---------------------------------
// The visitor signs in with the owner's own Google client (GOOGLE_CLIENT_ID /
// GOOGLE_CLIENT_SECRET on this Worker, its /api/auth/google/callback address
// registered with Google). Nothing goes through a broker: the start route sends
// the browser to accounts.google.com with this site's client id and this site's
// callback, the callback swaps the code for tokens, checks the id_token
// (signature, issuer, audience, nonce), and keeps the account and the session in
// the site's own D1. The pages carry no sign-in control while the site launches
// free first; these routes are what the switch turns on.
//
// This site never signed visitors in through Shipsite's sign-in broker (it had
// no sign-in at all: "coming soon"), so there is no broker hop to keep beside
// these routes. When GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not on the
// Worker the fallback is the not-connected state: /api/auth/config answers
// sign_in_ready:false and /api/auth/google/start sends the visitor back to the
// page with ?sign_in=unavailable instead of a broken Google screen.

const SESSION_COOKIE = "shipsite_session";
// The hint cookie is named shipsite_session_hint (platform session contract).
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_DAYS = 30;
// Google's published signing keys (https://www.googleapis.com/oauth2/v3/certs):
// fetched through jose, cached by the runtime, matched by the token's kid.
const GOOGLE_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function googleClient(env) {
  const id = String(env.GOOGLE_CLIENT_ID ?? "").trim();
  const secret = String(env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!id || !secret) return null;
  return { id, secret };
}

function secureFlag(request) {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

// Only a path on this site: an absolute URL or a protocol-relative one ("//x")
// would turn the callback into an open redirect.
function safeReturnTo(value) {
  const raw = String(value ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  return raw.slice(0, 300);
}

function withParam(path, key, value) {
  const [base, hash] = String(path).split("#");
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash ? `#${hash}` : ""}`;
}

function randomToken(bytes = 32) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyGoogleIdToken(idToken, clientId, nonce) {
  const { payload } = await jwtVerify(idToken, GOOGLE_KEYS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
  });
  if (!nonce || payload.nonce !== nonce) throw new Error("nonce_mismatch");
  if (payload.azp && payload.azp !== clientId) throw new Error("azp_mismatch");
  return payload;
}

// The session the browser carries: a hash of the cookie's token, the Google
// account it belongs to, and the visitor id the account was linked to.
async function sessionFrom(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const row = await env.DB.prepare(
    "SELECT s.id, s.user_sub, s.user_email, s.expires_at, u.name, u.picture, u.visitor_id FROM shipsite_sessions s LEFT JOIN shipsite_users u ON u.sub = s.user_sub WHERE s.token_hash = ?1",
  )
    .bind(await sha256Hex(token))
    .first();
  if (!row) return null;
  if (String(row.expires_at ?? "") < nowIso()) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?1").bind(row.id).run();
    return null;
  }
  return {
    id: row.id,
    user_sub: row.user_sub,
    user_email: row.user_email,
    name: row.name ?? null,
    picture: row.picture ?? null,
    visitor_id: row.visitor_id ?? null,
  };
}

// The plan of the visitor behind the account: the best of the visitors rows the
// account is linked to (the one it signed in with and the one it signs in from).
async function planForAccount(env, ids) {
  const rank = { free: 0, pro: 1, studio: 2 };
  let tier = "free";
  let status = "free";
  for (const id of [...new Set((ids ?? []).filter(Boolean))]) {
    const row = await env.DB.prepare("SELECT tier, status FROM visitors WHERE id = ?1").bind(id).first();
    if (!row) continue;
    const found = TIERS[row.tier] ? row.tier : "free";
    if (rank[found] > rank[tier]) {
      tier = found;
      status = String(row.status ?? "");
    }
  }
  const subscription = tier !== "free" && !["canceled", "expired", "refunded"].includes(status);
  return { plan: tier, subscription };
}

// The visitor row that carries the plan an account (or a guest browser) is on,
// with what /account/ shows and what the cancel path needs.
async function planDetailsFor(env, ids) {
  const rank = { free: 0, pro: 1, studio: 2 };
  let best = null;
  for (const id of [...new Set((ids ?? []).filter(Boolean))]) {
    const row = await env.DB.prepare(
      "SELECT id, tier, status, plan_id, period, stripe_customer_id, stripe_subscription_id, current_period_end, cancel_at_period_end FROM visitors WHERE id = ?1",
    )
      .bind(id)
      .first();
    if (!row) continue;
    const tier = TIERS[row.tier] ? row.tier : "free";
    const better =
      !best ||
      rank[tier] > rank[best.tier] ||
      (rank[tier] === rank[best.tier] && String(row.status ?? "") === "active" && String(best.status ?? "") !== "active");
    if (better) best = { ...row, tier };
  }
  return best;
}

// The tier this request exports under: the browser's own visitor row plus, for
// a signed-in visitor, the row the account is linked to (a plan bought on
// another browser still unlocks here).
async function tierForRequest(env, request, visitorId) {
  const rank = { free: 0, pro: 1, studio: 2 };
  const record = await ensureVisitor(env, visitorId);
  const fromBrowser = TIERS[record.tier] ? record.tier : "free";
  const session = await sessionFrom(request, env);
  const plan = await planForAccount(env, [visitorId, session?.visitor_id]);
  return rank[plan.plan] > rank[fromBrowser] ? plan.plan : fromBrowser;
}

function planAmount(tierId, period) {
  const interval = period === "year" ? "year" : "month";
  const row = PLAN_ROWS.find((item) => item.tierId === tierId && item.interval === interval);
  return row ? row.amount / 100 : null;
}

// The tables this Worker reads, as the migration creates them: a database
// that has not had migrations/ applied yet (a fresh preview, a local dev D1)
// gets them on the first API call instead of answering 500.
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, tier TEXT NOT NULL DEFAULT 'free', status TEXT NOT NULL DEFAULT 'free', plan_id TEXT, period TEXT, stripe_customer_id TEXT, stripe_subscription_id TEXT, current_period_end TEXT, cancel_at_period_end INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS visitors_customer ON visitors (stripe_customer_id)",
  "CREATE TABLE IF NOT EXISTS export_usage (visitor_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (visitor_id, day))",
  "CREATE TABLE IF NOT EXISTS presets (id TEXT PRIMARY KEY, visitor_id TEXT NOT NULL, name TEXT NOT NULL, settings TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS presets_visitor ON presets (visitor_id, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, visitor_id TEXT, name TEXT NOT NULL, props TEXT, created_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS events_name ON events (name, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS shipsite_events_occurred_at ON shipsite_events (occurred_at)",
  "CREATE INDEX IF NOT EXISTS shipsite_events_name ON shipsite_events (name, occurred_at)",
  "CREATE TABLE IF NOT EXISTS shipsite_users (sub TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT, picture TEXT, visitor_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS guest_purchases (email TEXT PRIMARY KEY, tier TEXT NOT NULL, period TEXT, status TEXT NOT NULL DEFAULT 'active', stripe_customer_id TEXT, stripe_subscription_id TEXT, current_period_end TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS guest_purchases_customer ON guest_purchases (stripe_customer_id)",
  // One open checkout per browser, kept so a returning visitor is offered the
  // plan they left (step 8 recovery). Resolved on purchase or explicit "no".
  "CREATE TABLE IF NOT EXISTS abandoned_checkouts (visitor_id TEXT PRIMARY KEY, plan TEXT NOT NULL, period TEXT, opened_at TEXT NOT NULL, resolved_at TEXT, outcome TEXT)",
  "CREATE TABLE IF NOT EXISTS shipsite_sessions (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_sub TEXT NOT NULL, user_email TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS shipsite_sessions_token ON shipsite_sessions (token_hash)",
  "CREATE INDEX IF NOT EXISTS shipsite_sessions_user ON shipsite_sessions (user_sub, expires_at)",
  "CREATE TABLE IF NOT EXISTS shipsite_oauth_states (state TEXT PRIMARY KEY, nonce TEXT NOT NULL, return_to TEXT NOT NULL, redirect_uri TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS payment_orders (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, visitor_id TEXT, buyer_email TEXT, tier_id TEXT NOT NULL, period TEXT NOT NULL, amount_cents INTEGER NOT NULL, checkout_amount_cents INTEGER NOT NULL, currency TEXT NOT NULL, price_id TEXT NOT NULL, provider TEXT NOT NULL DEFAULT 'stripe', provider_session_id TEXT, provider_customer_id TEXT, provider_subscription_id TEXT, provider_payment_intent_id TEXT, provider_charge_id TEXT, status TEXT NOT NULL DEFAULT 'pending', paid_amount_cents INTEGER NOT NULL DEFAULT 0, refunded_amount_cents INTEGER NOT NULL DEFAULT 0, current_period_end TEXT, last_subscription_event_at INTEGER NOT NULL DEFAULT 0, cancelled_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_session ON payment_orders (provider_session_id) WHERE provider_session_id IS NOT NULL",
  "CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_subscription ON payment_orders (provider_subscription_id) WHERE provider_subscription_id IS NOT NULL",
  "CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_payment_intent ON payment_orders (provider_payment_intent_id) WHERE provider_payment_intent_id IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS payment_orders_charge ON payment_orders (provider_charge_id)",
  "CREATE INDEX IF NOT EXISTS payment_orders_customer ON payment_orders (provider_customer_id)",
  "CREATE TABLE IF NOT EXISTS payment_event_receipts (event_id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, event_type TEXT NOT NULL, project_id TEXT NOT NULL, order_id TEXT, source TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS payment_event_receipts_order ON payment_event_receipts (order_id)",
  "CREATE TABLE IF NOT EXISTS payment_refunds (provider_refund_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL, event_created INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS payment_refunds_order ON payment_refunds (order_id)",
];

let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  try {
    for (const sql of SCHEMA) await env.DB.prepare(sql).run();
    // A database migrated before the account page existed gets the column the
    // cancel path writes; the ALTER does nothing once it is there.
    try {
      await env.DB.prepare("ALTER TABLE visitors ADD COLUMN cancel_at_period_end INTEGER NOT NULL DEFAULT 0").run();
    } catch {
      /* the column is already there */
    }
    schemaReady = true;
  } catch (err) {
    console.error("ensureSchema failed", err);
  }
}

/** One row in the site's event record, written by the Worker itself ("evs_"): a
 *  purchase or refund the browser could only claim, a checkout the Worker started. */
const EVENT_VERSION_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/;

/** The version marker a server-written event carries: only the deploy's own
 *  env value, validated, never a browser claim. Absent env: no marker at all. */
function serverEventVersion(env) {
  const value = env?.SHIPSITE_EVENT_VERSION;
  return typeof value === "string" && EVENT_VERSION_RE.test(value) ? value : undefined;
}

async function recordSiteEvent(env, name, pathname, props) {
  try {
    // Ignore any version the caller took from a browser claim; the deploy env decides.
    const stored = { ...(props ?? {}) };
    delete stored.site_version_id;
    const version = serverEventVersion(env);
    if (version) stored.site_version_id = version;
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    )
      .bind(`evs_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`, name, pathname ?? null, JSON.stringify(stored).slice(0, 4000), nowIso())
      .run();
  } catch (err) {
    console.error("recordSiteEvent failed", err);
  }
}

async function ensureVisitor(env, id) {
  const found = await env.DB.prepare("SELECT id, tier, plan_id, period, status FROM visitors WHERE id = ?1").bind(id).first();
  if (found) return found;
  const at = nowIso();
  await env.DB.prepare(
    "INSERT INTO visitors (id, tier, status, created_at, updated_at) VALUES (?1, 'free', 'free', ?2, ?2)",
  ).bind(id, at).run();
  return { id, tier: "free", plan_id: null, period: null, status: "free" };
}

async function usageFor(env, id) {
  const row = await env.DB.prepare("SELECT count FROM export_usage WHERE visitor_id = ?1 AND day = ?2").bind(id, todayKey()).first();
  return row?.count ?? 0;
}

// ---- Stripe ---------------------------------------------------------------

async function stripe(env, path, params) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null) body.append(key, String(value));
  }
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeKey(env)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": "2024-06-20",
    },
    body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message ?? `stripe_${response.status}`;
    throw new Error(message);
  }
  return data;
}

async function stripeList(env, path) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${stripeKey(env)}`, "Stripe-Version": "2024-06-20" },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? `stripe_${response.status}`);
  return data;
}

// The owner's Stripe account holds the products of every site they run, far
// more than one page. A list is paged through until Stripe says there is no
// more, so this site's own tagged products are always found and never a
// neighbour's.
async function stripeListAll(env, path, maxPages = 20) {
  const joiner = path.includes("?") ? "&" : "?";
  const out = [];
  let cursor = "";
  for (let page = 0; page < maxPages; page += 1) {
    const listed = await stripeList(env, `${path}${joiner}limit=100${cursor ? `&starting_after=${encodeURIComponent(cursor)}` : ""}`);
    const data = Array.isArray(listed?.data) ? listed.data : [];
    out.push(...data);
    if (!listed?.has_more || data.length === 0) return { data: out, has_more: false };
    cursor = data[data.length - 1]?.id ?? "";
    if (!cursor) return { data: out, has_more: false };
  }
  // The page cap was reached: the caller must not treat a partial list as the
  // whole catalog.
  return { data: out, has_more: true };
}

// The site's products carry metadata.shipsite_project_id / shipsite_tier_id.
// The price for a plan is the active USD price of that product and interval.
async function findPrice(env, tierId, interval, amount) {
  const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
  // No project id, no ownership: the Worker never charges a price it cannot
  // tie to this site.
  if (!project) return null;
  const products = await stripeListAll(env, "products?active=true");
  if (products.has_more) return null;
  // An annual tier is its own product in the pricing contract (pro-annual), so
  // a yearly row looks there as well as at the monthly product.
  const wanted = interval === "year" ? [tierId, `${tierId}-annual`] : [tierId];
  const matches = [];
  for (const product of products.data ?? []) {
    const tags = product?.metadata ?? {};
    // Another site's product with the same tier and the same amount is not
    // this site's product.
    if (String(tags.shipsite_project_id ?? "").trim() !== project) continue;
    if (!wanted.includes(tags.shipsite_tier_id) && !wanted.includes(tags.tier)) continue;
    const prices = await stripeList(env, `prices?active=true&limit=100&product=${encodeURIComponent(product.id)}`);
    for (const price of prices.data ?? []) {
      if (price?.currency === "usd" && price?.unit_amount === amount && (price?.recurring?.interval ?? "") === interval) {
        matches.push({ priceId: price.id, productId: product.id });
      }
    }
  }
  const unique = [...new Map(matches.map((match) => [match.priceId, match])).values()];
  // Two prices that both fit one plan make the charge ambiguous: checkout stops
  // before Stripe rather than guess which one the owner sells.
  return unique.length === 1 ? unique[0] : null;
}

// The products this site's checkout charges with, keyed by tier id, read from
// the same catalog the checkout reads (Stripe products tagged with this site's
// project id). Another site's catalog is never counted as ours.
async function productsFor(env) {
  const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
  if (!project || !stripeKey(env)) return {};
  const listed = await stripeListAll(env, "products?active=true");
  // A catalog too large to read in full is not this site's catalog: report none
  // rather than a partial answer.
  if (listed.has_more) return {};
  const out = {};
  for (const product of listed.data ?? []) {
    const meta = product?.metadata ?? {};
    if (String(meta.shipsite_project_id ?? "").trim() !== project) continue;
    const tier = String(meta.shipsite_tier_id ?? "").trim();
    if (!tier) continue;
    out[tier] = product.id;
  }
  return out;
}

// A first-time-buyer intro price: $1 for the first month of Pro. Stripe's
// promotion code carries the first_time_transaction restriction, so a buyer
// who cancels does not get it again. Stored once per mode in D1.
async function introPromo(env) {
  const mode = stripeMode(env);
  const key = `intro_promo:pro-month:${mode}`;
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?1").bind(key).first();
  if (row?.value) return row.value;
  const coupon = await stripe(env, "coupons", {
    amount_off: 500,
    currency: "usd",
    duration: "once",
    name: "Pro: $1 first month",
    "metadata[shipsite_project_id]": String(env.SHIPSITE_PROJECT_ID ?? ""),
    "metadata[shipsite_tier_id]": "pro",
  });
  const promo = await stripe(env, "promotion_codes", {
    coupon: coupon.id,
    "restrictions[first_time_transaction]": "true",
  });
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)")
    .bind(key, promo.id, nowIso())
    .run();
  return promo.id;
}

function verifyStripeSignature(payload, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((chunk) => {
      const [k, v] = chunk.split("=");
      return [k, v];
    }),
  );
  if (!parts.t || !parts.v1) return false;
  return hmacHex(secret, `${parts.t}.${payload}`).then((expected) => expected === parts.v1);
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// One D1 receipt is shared by Stripe's direct webhook and the owner relay.
// Effects and the relay's committed receipt are written in the same D1 batch.
async function claimPaymentEvent(env, event, payload, source) {
  const id = String(event?.id ?? "");
  if (!/^evt_[A-Za-z0-9_]{8,}$/.test(id)) throw new Error("provider_event_invalid");
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload)))]
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const at = nowIso();
  const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
  const existing = await env.DB.prepare("SELECT payload_hash, status, updated_at FROM payment_event_receipts WHERE event_id = ?1").bind(id).first();
  if (existing) {
    if (existing.payload_hash !== digest) throw new Error("provider_event_conflict");
    if (existing.status === "committed") return { duplicate: true, id };
    const stale = !existing.updated_at || Date.now() - Date.parse(existing.updated_at) > 120000;
    if (existing.status !== "failed" && !stale) return { retry: true, id };
    await env.DB.prepare("UPDATE payment_event_receipts SET status = 'processing', source = ?2, updated_at = ?3 WHERE event_id = ?1").bind(id, source, at).run();
    return { duplicate: false, id };
  }
  try {
    await env.DB.prepare("INSERT INTO payment_event_receipts (event_id, source, event_type, payload_hash, project_id, status, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 'processing', ?6, ?6)")
      .bind(id, source, String(event.type ?? ""), digest, project, at).run();
    return { duplicate: false, id };
  } catch (error) {
    const raced = await env.DB.prepare("SELECT status FROM payment_event_receipts WHERE event_id = ?1").bind(id).first();
    if (raced?.status === "committed") return { duplicate: true, id };
    throw error;
  }
}

function paymentEventCommittedStatement(eventId, orderId) {
  return { sql: "UPDATE payment_event_receipts SET status = 'committed', order_id = ?2, updated_at = ?3 WHERE event_id = ?1", params: [eventId, orderId ?? null, nowIso()] };
}

async function paymentEventFailed(env, eventId) {
  await env.DB.prepare("UPDATE payment_event_receipts SET status = 'failed', updated_at = ?2 WHERE event_id = ?1").bind(eventId, nowIso()).run();
}

async function loadRelayOrder(env, object) {
  const metadata = object?.metadata ?? {};
  const orderId = String(metadata.shipsite_order_id ?? object?.subscription_details?.metadata?.shipsite_order_id ?? "");
  const subscription = typeof object?.subscription === "string" ? object.subscription : object?.subscription?.id;
  const paymentIntent = typeof object?.payment_intent === "string" ? object.payment_intent : object?.payment_intent?.id;
  if (/^ord_[a-f0-9]{32}$/.test(orderId)) {
    return env.DB.prepare("SELECT * FROM payment_orders WHERE id = ?1").bind(orderId).first();
  }
  if (object?.id && String(object.id).startsWith("cs_")) {
    return env.DB.prepare("SELECT * FROM payment_orders WHERE provider_session_id = ?1").bind(object.id).first();
  }
  if (subscription) return env.DB.prepare("SELECT * FROM payment_orders WHERE provider_subscription_id = ?1").bind(subscription).first();
  if (paymentIntent) return env.DB.prepare("SELECT * FROM payment_orders WHERE provider_payment_intent_id = ?1").bind(paymentIntent).first();
  return null;
}

function relayFailure(message, status = 422) {
  const error = new Error(message);
  error.relayStatus = status;
  return error;
}

async function processRelayEvent(env, event, eventId) {
  const type = String(event.type ?? "");
  const object = event?.data?.object ?? {};
  const metadata = object?.metadata ?? object?.subscription_details?.metadata ?? {};
  const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
  // The relay's livemode gate already ran for relay-delivered events; the direct
  // webhook receives the mode its own keys charge in (preview: test). The strong
  // cross-check for both paths is this project tag on the event's own metadata.
  if (!project || String(metadata.shipsite_project_id ?? "") !== project) {
    throw relayFailure("project_mismatch");
  }
  // The environment is the one this Worker's keys charge in: a test session
  // never grants a plan on the live site, nor a live one on preview.
  if (object?.livemode !== undefined && Boolean(object.livemode) !== (stripeMode(env) === "live")) {
    throw relayFailure("environment_mismatch");
  }
  const order = await loadRelayOrder(env, object);
  if (!order || order.project_id !== project) throw relayFailure("order_not_found");
  const orderId = String(metadata.shipsite_order_id ?? order.id);
  if (orderId !== order.id) throw relayFailure("order_mismatch");
  const at = nowIso();
  const statements = [];
  const subscription = typeof object?.subscription === "string" ? object.subscription : object?.subscription?.id;
  const paymentIntent = typeof object?.payment_intent === "string" ? object.payment_intent : object?.payment_intent?.id;
  const customer = typeof object?.customer === "string" ? object.customer : object?.customer?.id;
  const amount = Number(object?.amount_total ?? object?.amount_paid ?? object?.amount_refunded ?? object?.amount ?? 0);
  const currency = String(object?.currency ?? "usd").toLowerCase();
  const tier = String(metadata.shipsite_tier_id ?? order.tier_id);
  const period = String(metadata.shipsite_period ?? order.period);
  const buyer = String(order.buyer_email ?? "").trim().toLowerCase();
  const visitor = String(order.visitor_id);

  if (type === "checkout.session.completed") {
    if (object.id !== order.provider_session_id || object.status !== "complete" || object.payment_status !== "paid" || object.mode !== "subscription") throw relayFailure("checkout_state_invalid");
    // The callback can reach this Worker before the browser returns, so the
    // buyer is resolved here from the signed session; once the order names a
    // buyer, every event must name the same one.
    const sessionBuyer = String(object?.customer_details?.email ?? object?.customer_email ?? "").trim().toLowerCase();
    const paidBuyer = buyer || sessionBuyer;
    if (!paidBuyer || sessionBuyer !== paidBuyer || !customer || !subscription || !paymentIntent) throw relayFailure("buyer_or_reference_missing");
    if (amount !== order.checkout_amount_cents || currency !== "usd") throw relayFailure("amount_or_currency_mismatch");
    const price = object?.line_items?.data?.[0]?.price ?? object?.subscription?.items?.data?.[0]?.price;
    if (price && (price.id !== order.price_id || Number(price.unit_amount) !== order.amount_cents || String(price.currency).toLowerCase() !== "usd")) throw relayFailure("price_mismatch");
    const periodEnd = typeof object.subscription === "object" && object.subscription.current_period_end
      ? new Date(object.subscription.current_period_end * 1000).toISOString() : null;
    statements.push(
      { sql: "UPDATE payment_orders SET status = 'active', provider_customer_id = ?2, provider_subscription_id = ?3, provider_payment_intent_id = ?4, buyer_email = ?5, current_period_end = COALESCE(?6, current_period_end), last_subscription_event_at = ?7, updated_at = ?8 WHERE id = ?1", params: [order.id, customer, subscription, paymentIntent, paidBuyer, periodEnd, Number(event.created), at] },
      { sql: "INSERT INTO visitors (id, tier, plan_id, period, status, stripe_customer_id, stripe_subscription_id, current_period_end, created_at, updated_at) VALUES (?1, ?2, ?2, ?3, 'active', ?4, ?5, ?6, ?7, ?7) ON CONFLICT(id) DO UPDATE SET tier = ?2, plan_id = ?2, period = ?3, status = 'active', stripe_customer_id = ?4, stripe_subscription_id = ?5, current_period_end = COALESCE(?6, current_period_end), updated_at = ?7", params: [visitor, tier, period, customer, subscription, periodEnd, at] },
      { sql: "INSERT INTO guest_purchases (email, tier, period, status, stripe_customer_id, stripe_subscription_id, current_period_end, created_at, updated_at) VALUES (?1, ?2, ?3, 'active', ?4, ?5, ?6, ?7, ?7) ON CONFLICT(email) DO UPDATE SET tier = ?2, period = ?3, status = 'active', stripe_customer_id = ?4, stripe_subscription_id = ?5, current_period_end = COALESCE(?6, current_period_end), updated_at = ?7", params: [paidBuyer, tier, period, customer, subscription, periodEnd, at] },
      { sql: "INSERT INTO events (id, visitor_id, name, props, created_at) VALUES (?1, ?2, 'purchase', ?3, ?4)", params: [`e_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, visitor, JSON.stringify({ amount_usd: amount / 100, tier, order: order.id }), at] },
      { sql: "UPDATE abandoned_checkouts SET resolved_at = ?2, outcome = 'purchased' WHERE visitor_id = ?1 AND resolved_at IS NULL", params: [visitor, at] },
    );
  } else if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(type)) {
    if (object.id !== order.provider_subscription_id || !customer || customer !== order.provider_customer_id) throw relayFailure("subscription_reference_mismatch");
    const item = object?.items?.data?.[0];
    if (!item || item?.price?.id !== order.price_id || Number(item?.price?.unit_amount) !== order.amount_cents || String(item?.price?.currency ?? "").toLowerCase() !== "usd") throw relayFailure("price_mismatch");
    const itemBuyer = String(object?.metadata?.buyer_email ?? buyer).trim().toLowerCase();
    if (itemBuyer !== buyer) throw relayFailure("buyer_mismatch");
    const periodEnd = object.current_period_end ? new Date(object.current_period_end * 1000).toISOString() : null;
    const active = type !== "customer.subscription.deleted" && ["active", "trialing"].includes(String(object.status));
    const newer = Number(event.created) >= Number(order.last_subscription_event_at ?? 0);
    statements.push({ sql: "UPDATE payment_orders SET status = ?2, current_period_end = COALESCE(?3, current_period_end), last_subscription_event_at = ?4, updated_at = ?5 WHERE id = ?1", params: [order.id, active ? "active" : "cancelled", periodEnd, Number(event.created), at] });
    if (newer) {
      statements.push(
        { sql: "UPDATE visitors SET tier = ?2, status = ?3, current_period_end = COALESCE(?4, current_period_end), updated_at = ?5 WHERE stripe_subscription_id = ?1", params: [order.provider_subscription_id, active ? tier : "free", active ? "active" : "cancelled", periodEnd, at] },
        { sql: "UPDATE guest_purchases SET tier = ?2, status = ?3, current_period_end = COALESCE(?4, current_period_end), updated_at = ?5 WHERE stripe_subscription_id = ?1", params: [order.provider_subscription_id, active ? tier : "free", active ? "active" : "cancelled", periodEnd, at] },
      );
    }
    if (type === "customer.subscription.updated") {
      statements.push({ sql: "INSERT INTO events (id, visitor_id, name, props, created_at) VALUES (?1, ?2, 'purchase', ?3, ?4)", params: [`e_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, visitor, JSON.stringify({ amount_usd: order.amount_cents / 100, tier, order: order.id, renewal: true }), at] });
    }
  } else if (["charge.refunded", "refund.created", "refund.updated"].includes(type)) {
    if (!Number.isInteger(amount) || amount <= 0 || amount > order.checkout_amount_cents || currency !== "usd") throw relayFailure("refund_amount_invalid");
    const providerRefund = String(object.id ?? "");
    const charge = typeof object.charge === "string" ? object.charge : object?.charge?.id;
    if (!providerRefund.startsWith("ch_") && !providerRefund.startsWith("re_")) throw relayFailure("refund_reference_missing");
    statements.push(
      { sql: "INSERT INTO payment_refunds (provider_refund_id, order_id, provider_charge_id, amount_cents, currency, status, event_created, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 'usd', ?5, ?6, ?7, ?7) ON CONFLICT(provider_refund_id) DO UPDATE SET amount_cents = excluded.amount_cents, status = excluded.status, event_created = excluded.event_created, updated_at = excluded.updated_at", params: [providerRefund, order.id, charge ?? null, amount, String(object.status ?? "succeeded"), Number(event.created), at] },
      { sql: "UPDATE payment_orders SET status = 'refunded', refunded_amount_cents = refunded_amount_cents + ?2, last_subscription_event_at = ?3, updated_at = ?4 WHERE id = ?1", params: [order.id, amount, Number(event.created), at] },
      { sql: "UPDATE visitors SET tier = 'free', status = 'refunded', updated_at = ?2 WHERE stripe_customer_id = ?1", params: [order.provider_customer_id, at] },
      { sql: "UPDATE guest_purchases SET tier = 'free', status = 'refunded', updated_at = ?2 WHERE stripe_customer_id = ?1", params: [order.provider_customer_id, at] },
      { sql: "INSERT INTO events (id, visitor_id, name, props, created_at) VALUES (?1, ?2, 'refund', ?3, ?4)", params: [`e_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, visitor, JSON.stringify({ amount_usd: amount / 100, tier, order: order.id }), at] },
    );
  } else {
    throw relayFailure("event_type_unsupported", 400);
  }
  statements.push(paymentEventCommittedStatement(eventId, order.id));
  return statements;
}

// The shared fulfillment for Stripe's direct webhook and the owner relay: the
// event arrives already verified (signature check lives with the caller), the
// receipt claims dedupe by provider event id, and the receipt commit rides the
// same D1 batch as the order/entitlement writes — { received: true } only
// after those writes land. Throws on failure; callers map that to their status.
async function fulfillStripeEvent(event, env, payload, source) {
  const claim = await claimPaymentEvent(env, event, payload, source);
  if (claim.duplicate) return { received: true, duplicate: true };
  if (claim.retry) return { received: true, deferred: true };
  let statements;
  try {
    statements = await processRelayEvent(env, event, claim.id);
  } catch (error) {
    await paymentEventFailed(env, claim.id).catch(() => {});
    throw error;
  }
  await env.DB.batch(statements.map((statement) => env.DB.prepare(statement.sql).bind(...statement.params)));
  // The purchase/refund analytics event rides after the committed receipt, so a
  // retried event records nothing twice (the claim above already deduped it).
  const type = String(event.type ?? "");
  const object = event.data?.object ?? {};
  const tierId = String(object?.metadata?.shipsite_tier_id ?? "");
  const cents = Number(object?.amount_total ?? object?.amount_paid ?? object?.amount_refunded ?? 0);
  const amountUsd = Number.isFinite(cents) ? cents / 100 : 0;
  const path = source === "relay" ? "/api/pay/relay" : "/api/pay/webhook";
  if (type === "checkout.session.completed" || type === "invoice.paid") {
    await recordSiteEvent(env, "purchase", path, { plan: tierId || "pro", amount_usd: amountUsd });
  } else if (type === "charge.refunded") {
    await recordSiteEvent(env, "refund", path, { plan: tierId || "pro", amount_usd: amountUsd });
  }
  return { received: true };
}

// ---- API ------------------------------------------------------------------

async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();
  // /api/pay/relay is answered above fetch by handleShipsiteRelay (signature,
  // replay and project checks in the platform module), which forwards verified
  // events into fulfillStripeEvent. It never reaches handleApi.

  if (!env.DB) return json({ error: "db_missing" }, 503);
  await ensureSchema(env);

  const visitor = visitorIdFrom(request);
  const cookie = visitor.fresh ? { "Set-Cookie": visitorCookie(visitor.id) } : {};

  if (path === "/api/export/claim" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const seconds = Number(body?.seconds ?? 0);
    const tierId = await tierForRequest(env, request, visitor.id);
    const limits = tierLimits(tierId);
    const used = await usageFor(env, visitor.id);
    const withinLength = !Number.isFinite(seconds) || seconds <= limits.longestMinutes * 60;
    const settle = async (outcome, hit) => {
      if (/headlesschrome|playwright|probe/i.test(request.headers.get("user-agent") ?? "")) return;
      await settleTrialTask(env, {
        stableJobId: stableJobIdFor(body, visitor.id, todayKey(), used + 1),
        access: tierId === "free" ? "free" : "paid",
        outcome,
        allowance: tierId === "free" ? limits.exportsPerDay * 30 : null,
        hit,
      });
    };
    if (!withinLength) {
      await settle("error", 0);
      return json(
        {
          allowed: false,
          reason: "length_limit",
          ...limits,
          remaining: Math.max(0, limits.exportsPerDay - used),
          daily_limit: limits.exportsPerDay,
          resets_at: resetsAt(),
        },
        200,
        cookie,
      );
    }
    if (used >= limits.exportsPerDay) {
      await settle("error", 0);
      return json(
        {
          allowed: false,
          reason: "daily_limit",
          ...limits,
          remaining: 0,
          daily_limit: limits.exportsPerDay,
          resets_at: resetsAt(),
        },
        200,
        cookie,
      );
    }
    await env.DB.prepare(
      "INSERT INTO export_usage (visitor_id, day, count) VALUES (?1, ?2, 1) ON CONFLICT(visitor_id, day) DO UPDATE SET count = count + 1",
    ).bind(visitor.id, todayKey()).run();
    await settle("ok", tierId === "free" && used + 1 === limits.exportsPerDay ? 1 : 0);
    return json(
      {
        allowed: true,
        ...limits,
        remaining: Math.max(0, limits.exportsPerDay - (used + 1)),
        daily_limit: limits.exportsPerDay,
        resets_at: resetsAt(),
      },
      200,
      cookie,
    );
  }

  if (path === "/api/export/usage" && method === "GET") {
    const tierId = await tierForRequest(env, request, visitor.id);
    const limits = tierLimits(tierId);
    const used = await usageFor(env, visitor.id);
    return json(
      {
        ...limits,
        used,
        remaining: Math.max(0, limits.exportsPerDay - used),
        daily_limit: limits.exportsPerDay,
        resets_at: resetsAt(),
      },
      200,
      cookie,
    );
  }

  if (path === "/api/presets") {
    if (method === "GET") {
      const rows = await env.DB.prepare(
        "SELECT id, name, settings, created_at FROM presets WHERE visitor_id = ?1 ORDER BY created_at DESC LIMIT 200",
      ).bind(visitor.id).all();
      return json({ presets: (rows.results ?? []).map((row) => ({ ...row, settings: safeJson(row.settings) })) }, 200, cookie);
    }
    if (method === "POST") {
      const body = await request.json().catch(() => ({}));
      const name = String(body?.name ?? "").trim().slice(0, 80);
      if (!name) return json({ error: "name_required" }, 400, cookie);
      const record = await ensureVisitor(env, visitor.id);
      const limit = record.tier === "studio" ? 100 : record.tier === "pro" ? 20 : 0;
      if (limit === 0) return json({ error: "presets_not_in_plan", limit: 0 }, 403, cookie);
      const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM presets WHERE visitor_id = ?1").bind(visitor.id).first();
      if ((count?.n ?? 0) >= limit) return json({ error: "preset_limit", limit }, 403, cookie);
      const id = `p_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      await env.DB.prepare("INSERT INTO presets (id, visitor_id, name, settings, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(id, visitor.id, name, JSON.stringify(body?.settings ?? {}), nowIso())
        .run();
      return json({ id, name, settings: body?.settings ?? {}, created_at: nowIso() }, 201, cookie);
    }
  }

  if (path.startsWith("/api/presets/") && method === "DELETE") {
    const id = path.slice("/api/presets/".length);
    const result = await env.DB.prepare("DELETE FROM presets WHERE id = ?1 AND visitor_id = ?2").bind(id, visitor.id).run();
    if (!result.meta?.changes) return json({ error: "not_found" }, 404, cookie);
    return json({ deleted: id }, 200, cookie);
  }

  if (path === "/api/pay/plan" && method === "GET") {
    // Public plan data for everyone; the caller's own plan only behind a
    // verified session. A cookie-free visitor sees the free plan and its
    // public limits — never a resolved buyer or private grant.
    const account = await sessionFrom(request, env);
    let tierId = "free";
    if (account) {
      const details = await planDetailsFor(env, [visitor.id, account.visitor_id]);
      if (TIERS[details?.tier]) tierId = details.tier;
    }
    return json({ ...plansPayload(env), visitor: { plan: tierId, limits: tierLimits(tierId) } }, 200, cookie);
  }

  // What /account/ shows: the signed-in visitor (or the guest browser that paid)
  // with the plan, when it renews, and what it allows.
  if (path === "/api/pay/me" && method === "GET") {
    const account = await sessionFrom(request, env);
    const details = await planDetailsFor(env, [visitor.id, account?.visitor_id]);
    const tierId = TIERS[details?.tier] ? details.tier : "free";
    const status = String(details?.status ?? "free");
    return json(
      {
        signedIn: Boolean(account),
        signInReady: Boolean(googleClient(env)),
        user: account ? { email: account.user_email ?? "", name: account.name ?? null } : null,
        plan: tierId,
        planName: { free: "Free", pro: "Pro", studio: "Studio" }[tierId] ?? "Free",
        status,
        period: details?.period ?? null,
        priceUsd: tierId === "free" ? 0 : planAmount(tierId, details?.period),
        subscription: tierId !== "free" && !["canceled", "expired", "refunded"].includes(status),
        currentPeriodEnd: details?.current_period_end ?? null,
        cancelAtPeriodEnd: Boolean(details?.cancel_at_period_end),
        canCancel: Boolean(details?.stripe_subscription_id) && Boolean(stripeKey(env)),
        limits: tierLimits(tierId),
      },
      200,
      cookie,
    );
  }

  // Cancelling stops the renewal at the end of the paid period (Stripe's own
  // cancel_at_period_end); the plan stays usable until then.
  if (path === "/api/pay/cancel" && method === "POST") {
    const account = await sessionFrom(request, env);
    const details = await planDetailsFor(env, [visitor.id, account?.visitor_id]);
    if (!details?.stripe_subscription_id) return json({ error: "no_subscription" }, 404, cookie);
    if (!stripeKey(env)) return json({ error: "payments_not_configured" }, 503, cookie);
    try {
      const subscription = await stripe(env, `subscriptions/${details.stripe_subscription_id}`, {
        cancel_at_period_end: "true",
      });
      await env.DB.prepare("UPDATE visitors SET cancel_at_period_end = 1, updated_at = ?2 WHERE id = ?1")
        .bind(details.id, nowIso())
        .run();
      await recordSiteEvent(env, "subscription_cancel", "/account/", { plan: details.tier });
      return json(
        {
          ok: true,
          cancelAtPeriodEnd: true,
          currentPeriodEnd: subscription?.current_period_end
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : details.current_period_end ?? null,
        },
        200,
        cookie,
      );
    } catch (error) {
      console.warn(`cancel-failed: ${error?.message ?? error}`);
      return json({ error: "cancel_failed" }, 502, cookie);
    }
  }

  // A refund request from /account/: stored where the contact form's messages
  // are stored, so the owner answers it the same way. The 14-day window and the
  // 7-day guarantee the refunds page prints are the site's rule, not the
  // browser's.
  if (path === "/api/pay/refund" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim();
    const message = String(body?.message ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "email_invalid" }, 400, cookie);
    const account = await sessionFrom(request, env);
    const details = await planDetailsFor(env, [visitor.id, account?.visitor_id]);
    const id = `rf_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(
        id,
        "/account/",
        JSON.stringify({
          topic: "refund",
          email: email.slice(0, 200),
          message: message.slice(0, 4000),
          plan: details?.tier ?? "free",
          plan_id: details?.plan_id ?? null,
          subscription: details?.stripe_subscription_id ?? null,
          account: account?.user_email ?? null,
          visitor: visitor.id,
        }),
        nowIso(),
      )
      .run();
    await recordSiteEvent(env, "refund_requested", "/account/", { plan: details?.tier ?? "free" });
    return json({ ok: true, stored: true, id }, 201, cookie);
  }

  if (path === "/api/pay/status" && method === "GET") {
    const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
    let products = {};
    if (stripeKey(env) && project) {
      try {
        products = await productsFor(env);
      } catch (error) {
        console.warn(`pay-status-products: ${error?.message ?? error}`);
      }
    }
    return json(
      { keysBound: Boolean(stripeKey(env)), mode: stripeMode(env), provider: "stripe", project, products },
      200,
      cookie,
    );
  }

  if (path === "/api/pay/checkout" && method === "GET") {
    const row = planRowFor(url.searchParams.get("plan"), url.searchParams.get("period"));
    if (!row) {
      await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", { reason: "invalid_plan" });
      return redirect(`${siteOrigin(env, request)}/pricing/?checkout=invalid`);
    }
    // Every buy click is the open event, before anything can fail: recovery
    // shows the plan this visitor asked for even when the session errors.
    await recordSiteEvent(env, "checkout_opened", "/pricing/", { plan: row.tierId, period: row.interval });
    try {
      await env.DB.prepare(
        "INSERT INTO abandoned_checkouts (visitor_id, plan, period, opened_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(visitor_id) DO UPDATE SET plan = ?2, period = ?3, opened_at = ?4, resolved_at = NULL, outcome = NULL",
      )
        .bind(visitor.id, row.tierId, row.interval, nowIso())
        .run();
    } catch (error) {
      console.warn(`abandoned-open-failed: ${error?.message ?? error}`);
    }
    if (!stripeKey(env)) {
      await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", { reason: "keys_missing", plan: row.tierId });
      return redirect(`${siteOrigin(env, request)}/pricing/?checkout=unavailable`);
    }
    try {
      const found = await findPrice(env, row.tierId, row.interval, row.amount);
      if (!found) {
        await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", { reason: "price_missing", plan: row.tierId, period: row.interval });
        return redirect(`${siteOrigin(env, request)}/pricing/?checkout=unavailable`);
      }
      const orderId = `ord_${crypto.randomUUID().replaceAll("-", "")}`;
      const params = {
        // Every plan is a recurring price: Stripe is told so, not left to
        // infer it from the price.
        mode: "subscription",
        // The session lives 2 hours; when it expires Stripe's own recovery link
        // can complete it, and the buyer opts into that at checkout
        // (consent_collection.promotions), so the recovery is consented once.
        expires_at: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
        // `consent_collection[promotions]` needs Stripe's promotion-consent ToS
        // accepted on this account; without it Stripe rejects the whole session
        // ("please visit ... to agree to the Terms of Service"), so buyers never
        // reached Stripe. `allow_promotion_codes` below already lets a buyer
        // enter a code at checkout, so this consent is not needed.
        "after_expiration[recovery][enabled]": "true",
        success_url: `${siteOrigin(env, request)}/api/pay/return?status=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteOrigin(env, request)}/api/pay/return?status=cancelled`,
        "line_items[0][price]": found.priceId,
        "line_items[0][quantity]": 1,
        "subscription_data[metadata][shipsite_tier_id]": row.tierId,
        "subscription_data[metadata][shipsite_period]": row.interval,
        "subscription_data[metadata][shipsite_project_id]": String(env.SHIPSITE_PROJECT_ID ?? ""),
        "subscription_data[metadata][shipsite_order_id]": orderId,
        "subscription_data[metadata][shipsite_price_id]": found.priceId,
        "subscription_data[metadata][visitor_id]": visitor.id,
        "metadata[shipsite_tier_id]": row.tierId,
        "metadata[shipsite_period]": row.interval,
        "metadata[shipsite_project_id]": String(env.SHIPSITE_PROJECT_ID ?? ""),
        "metadata[shipsite_order_id]": orderId,
        "metadata[shipsite_price_id]": found.priceId,
        "metadata[visitor_id]": visitor.id,
        client_reference_id: visitor.id,
        allow_promotion_codes: "true",
      };
      // A signed-in buyer gets the receipt on the account's address; a guest
      // still pays without an account (the browser keeps the plan).
      const account = await sessionFrom(request, env);
      if (account?.user_email) params.customer_email = account.user_email;
      let checkoutAmount = row.amount;
      if (row.key === "pro-month") {
        // The approved terms promise $1 first month. Without the intro
        // promotion the session would charge the full $6 under that promise,
        // so checkout stops here instead of charging a different amount.
        let promoId;
        try {
          promoId = await introPromo(env);
        } catch (error) {
          console.warn(`intro-promo-unavailable: ${error?.message ?? error}`);
          await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", { reason: "intro_unavailable", plan: row.tierId, period: row.interval });
          return redirect(`${siteOrigin(env, request)}/pricing/?checkout=unavailable`);
        }
        params["discounts[0][promotion_code]"] = promoId;
        delete params.allow_promotion_codes;
        checkoutAmount = Math.max(0, row.amount - 500);
      }
      const now = nowIso();
      await env.DB.prepare(
        `INSERT INTO payment_orders
         (id, project_id, visitor_id, tier_id, period, amount_cents, checkout_amount_cents,
          currency, price_id, provider, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'usd', ?8, 'stripe', 'pending', ?9, ?9)`,
      )
        .bind(orderId, String(env.SHIPSITE_PROJECT_ID ?? ""), visitor.id, row.tierId, row.interval, row.amount, checkoutAmount, found.priceId, now)
        .run();
      const session = await stripe(env, "checkout/sessions", params);
      // The session's own total is what the buyer pays: the plan's price, or
      // the first-period price when the intro discount applied. Anything else
      // is expired before a buyer can reach it.
      if (session?.mode !== "subscription" || Number(session?.amount_total) !== checkoutAmount || String(session?.currency ?? "").toLowerCase() !== "usd") {
        await stripe(env, `checkout/sessions/${session.id}/expire`, {}).catch(() => {});
        await env.DB.prepare("UPDATE payment_orders SET status = 'failed', updated_at = ?2 WHERE id = ?1").bind(orderId, nowIso()).run();
        await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", { reason: "total_mismatch", plan: row.tierId, period: row.interval });
        return redirect(`${siteOrigin(env, request)}/pricing/?checkout=error`);
      }
      await env.DB.prepare("UPDATE payment_orders SET provider_session_id = ?2, updated_at = ?3 WHERE id = ?1")
        .bind(orderId, session.id, nowIso())
        .run();
      await recordSiteEvent(env, "checkout", "/pricing/", { plan: row.tierId, period: row.interval });
      return redirect(session.url, 303, { "Set-Cookie": visitorCookie(visitor.id) });
    } catch (error) {
      console.warn(`checkout-failed: ${error?.message ?? error}`);
      await recordSiteEvent(env, "checkout_error", "/api/pay/checkout", {
        reason: `stripe:${String(error?.message ?? error).slice(0, 200)}`,
        plan: row.tierId,
        period: row.interval,
      });
      return redirect(`${siteOrigin(env, request)}/pricing/?checkout=error`);
    }
  }

  // Coming back from Stripe. The webhook is the usual way a payment becomes a
  // plan, but the owner's Stripe account already holds its 16 live endpoints, so
  // the return reads the session back from Stripe (never trusted from the URL)
  // and grants it the same way: the plan lands on this browser's visitor row and
  // on the receipt's email, so signing in with that email claims it anywhere.
  if (path === "/api/pay/return" && method === "GET") {
    const status = url.searchParams.get("status") === "success" ? "success" : "cancelled";
    const sessionId = String(url.searchParams.get("session_id") ?? "").trim();
    let granted = false;
    if (status === "success" && /^cs_[A-Za-z0-9_]{10,}$/.test(sessionId) && stripeKey(env)) {
      try {
        // The webhook is the usual way a payment becomes a plan, but the
        // owner's Stripe account already holds its 16 live endpoints, so the
        // return reads the session back from Stripe (never trusted from the
        // URL) and grants it the same way. A session alone grants nothing: it
        // must be paid, and bound to this project's own order, buyer, plan,
        // price, currency and total.
        const session = await stripeList(env, `checkout/sessions/${sessionId}?expand[]=subscription&expand[]=line_items.data.price`);
        const metadata = session?.metadata ?? {};
        const project = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
        const orderId = String(metadata.shipsite_order_id ?? "");
        const order = /^ord_[a-f0-9]{32}$/.test(orderId)
          ? await env.DB.prepare("SELECT * FROM payment_orders WHERE id = ?1").bind(orderId).first()
          : null;
        const idOf = (value) => (typeof value === "string" ? value : value?.id ?? null);
        const customer = idOf(session?.customer);
        const subscription = idOf(session?.subscription);
        const paymentIntent = idOf(session?.payment_intent);
        const subscriptionObject = session?.subscription && typeof session.subscription === "object" ? session.subscription : null;
        const price = session?.line_items?.data?.[0]?.price ?? subscriptionObject?.items?.data?.[0]?.price ?? null;
        const amount = Number(session?.amount_total ?? 0);
        const currency = String(session?.currency ?? "").toLowerCase();
        const tierId = String(metadata.shipsite_tier_id ?? "");
        const period = String(metadata.shipsite_period ?? "");
        const buyerId = String(order?.visitor_id ?? "");
        // The buyer is the address Stripe settled the session with, read back
        // from Stripe.
        const buyerEmail = String(session?.customer_details?.email ?? session?.customer_email ?? "").trim().toLowerCase();
        const settled = session?.status === "complete" && session?.payment_status === "paid" && session?.mode === "subscription";
        const owned = Boolean(project) && String(metadata.shipsite_project_id ?? "") === project && Boolean(order) && String(order.project_id) === project;
        const bound = Boolean(order) && session?.id === order.provider_session_id && String(session?.client_reference_id ?? "") === buyerId && String(metadata.visitor_id ?? "") === buyerId;
        const sameEnvironment = Boolean(session?.livemode) === (stripeMode(env) === "live");
        const samePlan = Boolean(order) && tierId === String(order.tier_id) && period === String(order.period) && currency === String(order.currency ?? "").toLowerCase() && amount === Number(order.checkout_amount_cents);
        const samePrice = Boolean(price) && price.id === order.price_id && Number(price.unit_amount) === Number(order.amount_cents) && String(price.currency ?? "").toLowerCase() === "usd";
        const sameBuyer = Boolean(buyerEmail) && (!order?.buyer_email || String(order.buyer_email).trim().toLowerCase() === buyerEmail);
        if (settled && owned && bound && sameEnvironment && samePlan && samePrice && sameBuyer && customer && subscription && paymentIntent) {
          if (order.status === "pending") {
            const at = nowIso();
            const periodEnd = subscriptionObject?.current_period_end ? new Date(subscriptionObject.current_period_end * 1000).toISOString() : null;
            const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ id: session.id, order: order.id, amount, currency, tierId, period, buyerEmail }))))]
              .map((byte) => byte.toString(16).padStart(2, "0")).join("");
            await ensureVisitor(env, buyerId);
            // Receipt, payment and access in one D1 batch: a grant is complete
            // or absent, and a second return finds the receipt and adds nothing.
            await env.DB.batch([
              env.DB.prepare("INSERT INTO payment_event_receipts (event_id, payload_hash, event_type, project_id, order_id, source, status, created_at, updated_at) VALUES (?1, ?2, 'checkout.session.return', ?3, ?4, 'return', 'committed', ?5, ?5)")
                .bind(`ret_${session.id}`, digest, project, order.id, at),
              env.DB.prepare("UPDATE payment_orders SET status = 'active', provider_customer_id = ?2, provider_subscription_id = ?3, provider_payment_intent_id = ?4, buyer_email = ?5, paid_amount_cents = ?6, current_period_end = COALESCE(?7, current_period_end), updated_at = ?8 WHERE id = ?1 AND status = 'pending'")
                .bind(order.id, customer, subscription, paymentIntent, buyerEmail, amount, periodEnd, at),
              env.DB.prepare("INSERT INTO visitors (id, tier, plan_id, period, status, stripe_customer_id, stripe_subscription_id, current_period_end, created_at, updated_at) VALUES (?1, ?2, ?2, ?3, 'active', ?4, ?5, ?6, ?7, ?7) ON CONFLICT(id) DO UPDATE SET tier = ?2, plan_id = ?2, period = ?3, status = 'active', stripe_customer_id = ?4, stripe_subscription_id = ?5, current_period_end = COALESCE(?6, current_period_end), updated_at = ?7")
                .bind(buyerId, tierId, period, customer, subscription, periodEnd, at),
              env.DB.prepare("INSERT INTO guest_purchases (email, tier, period, status, stripe_customer_id, stripe_subscription_id, current_period_end, created_at, updated_at) VALUES (?1, ?2, ?3, 'active', ?4, ?5, ?6, ?7, ?7) ON CONFLICT(email) DO UPDATE SET tier = ?2, period = ?3, status = 'active', stripe_customer_id = ?4, stripe_subscription_id = ?5, current_period_end = COALESCE(?6, guest_purchases.current_period_end), updated_at = ?7")
                .bind(buyerEmail, tierId, period, customer, subscription, periodEnd, at),
              env.DB.prepare("INSERT INTO events (id, visitor_id, name, props, created_at) VALUES (?1, ?2, 'purchase', ?3, ?4)")
                .bind(`e_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`, buyerId, JSON.stringify({ amount_usd: amount / 100, tier: tierId, order: order.id }), at),
              env.DB.prepare("UPDATE abandoned_checkouts SET resolved_at = ?2, outcome = 'purchased' WHERE visitor_id = ?1 AND resolved_at IS NULL")
                .bind(buyerId, at),
            ]);
            granted = true;
            await recordSiteEvent(env, "purchase", "/api/pay/return", { plan: tierId, period, amount_usd: amount / 100 });
          } else if (order.status === "active") {
            // Already granted by the signed callback: the return adds nothing.
            granted = true;
          }
          // A refunded or cancelled order stays as it is.
        } else {
          await recordSiteEvent(env, "checkout_error", "/api/pay/return", { reason: "return_unverified" });
        }
      } catch (error) {
        console.warn(`return-verify-failed: ${error?.message ?? error}`);
      }
    } else if (status === "cancelled") {
      await recordSiteEvent(env, "checkout_cancelled", "/api/pay/return", {});
      // The row stays open: this browser can still be shown the plan it left.
    }
    // Only a plan this Worker actually granted is reported as a success.
    const outcome = status === "success" && !granted ? "pending" : status;
    return redirect(`${siteOrigin(env, request)}/account/?checkout=${outcome}`, 303);
  }

  if (path === "/api/pay/portal" && method === "GET") {
    const record = await ensureVisitor(env, visitor.id);
    const customer = record?.stripe_customer_id;
    if (!customer || !stripeKey(env)) return redirect(`${siteOrigin(env, request)}/pricing/?portal=unavailable`);
    try {
      const session = await stripe(env, "billing_portal/sessions", {
        customer,
        return_url: `${siteOrigin(env, request)}/pricing/`,
      });
      return redirect(session.url, 303);
    } catch (error) {
      console.warn(`portal-failed: ${error?.message ?? error}`);
      return redirect(`${siteOrigin(env, request)}/pricing/?portal=error`);
    }
  }

  // Recovery of an abandoned checkout, with consent. The pricing page asks once;
  // a "No thanks" resolves the row here so it is never shown again.
  if (path === "/api/pay/abandoned" && method === "GET") {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    try {
      const row = await env.DB.prepare(
        "SELECT plan, period, opened_at FROM abandoned_checkouts WHERE visitor_id = ?1 AND resolved_at IS NULL AND opened_at >= ?2",
      )
        .bind(visitor.id, cutoff)
        .first();
      return json({ plan: row?.plan ?? null, period: row?.period ?? null, openedAt: row?.opened_at ?? null }, 200, cookie);
    } catch (err) {
      console.warn(`abandoned-read-failed: ${err?.message ?? err}`);
      return json({ plan: null, period: null, openedAt: null }, 200, cookie);
    }
  }

  if (path === "/api/pay/abandoned" && method === "POST") {
    try {
      await env.DB.prepare(
        "UPDATE abandoned_checkouts SET resolved_at = ?2, outcome = 'dismissed' WHERE visitor_id = ?1 AND resolved_at IS NULL",
      )
        .bind(visitor.id, nowIso())
        .run();
      await recordSiteEvent(env, "recovery_dismissed", "/pricing/", { plan: null });
    } catch (err) {
      console.warn(`abandoned-dismiss-failed: ${err?.message ?? err}`);
    }
    return json({ ok: true }, 200, cookie);
  }

  if (path === "/api/stats/results" && method === "GET") {
    // The honest count of the tool's real results in the last 7 days — zero is a
    // valid answer and is shown as one.
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    try {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?1",
      )
        .bind(cutoff)
        .first();
      return json({ results: row?.n ?? 0, windowDays: 7 }, 200, cookie);
    } catch (err) {
      console.warn(`stats-results-failed: ${err?.message ?? err}`);
      return json({ results: 0, windowDays: 7 }, 200, cookie);
    }
  }

  if (path === "/api/pay/webhook" && method === "POST") {
    const raw = await request.text();
    const secret = String(env.STRIPE_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET ?? "").trim();
    const signature = request.headers.get("Stripe-Signature");
    // The signature is checked first, and an event that does not verify is a
    // refusal (400 JSON), never a server error: a 5xx only tells the provider to
    // retry the same unverifiable POST. Nothing is granted without a match.
    const signatureOk = await verifyStripeSignature(raw, signature, secret);
    if (!signatureOk) {
      if (!secret) console.warn("webhook-secret-missing: refused an unverifiable event");
      return json({ error: signature ? "bad_signature" : "signature_missing" }, 400);
    }
    let event = {};
    try {
      event = JSON.parse(raw);
    } catch {
      return json({ error: "bad_json" }, 400);
    }
    // The event is verified; the same shared fulfillment serves the signed
    // platform relay, with the same dedupe and the same grant rules.
    try {
      return await fulfillStripeEvent(event, env, raw, "stripe_webhook");
    } catch (err) {
      if (err?.relayStatus) return json({ error: String(err.message).slice(0, 100) }, err.relayStatus);
      console.warn(`webhook-fulfillment-failed: ${err?.message ?? err}`);
      return json({ error: "fulfillment_failed" }, 500);
    }
  }

  // ---- sign-in with the site's own Google client ---------------------------
  // The site signs visitors in directly with GOOGLE_CLIENT_ID /
  // GOOGLE_CLIENT_SECRET (no broker). While the site launches free first no
  // page links here; the platform's switch turns the control on, and these
  // routes are what it turns on.

  if (path.startsWith("/api/auth/") && path !== "/api/auth/config") {
    await ensureSchema(env);
  }

  if (path === "/api/auth/config" && method === "GET") {
    return json({ sign_in_ready: Boolean(googleClient(env)) }, 200, cookie);
  }

  if (path === "/api/auth/google/start" && method === "GET") {
    const origin = siteOrigin(env, request);
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    const client = googleClient(env);
    // Without a configured provider this site's sign-in is unavailable, not a
    // dead link: a browser navigation lands on the tool with the reason, a
    // fetch gets the JSON 409 (owner-accounts.md, "Sign in with Google").
    if (!client) {
      const accept = request.headers.get("accept") ?? "";
      if (!request.headers.get("x-requested-with") && accept.includes("text/html")) {
        return redirect(`${origin}${withParam(returnTo, "sign_in", "unavailable")}`, 303);
      }
      return json({ error: "sign_in_unavailable", provider: "google" }, 409);
    }
    const state = randomToken(24);
    const nonce = randomToken(24);
    const redirectUri = `${origin}/api/auth/google/callback`;
    await env.DB.prepare(
      "INSERT INTO shipsite_oauth_states (state, nonce, return_to, redirect_uri, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    )
      .bind(state, nonce, returnTo, redirectUri, nowIso())
      .run();
    await env.DB.prepare("DELETE FROM shipsite_oauth_states WHERE created_at < ?1")
      .bind(new Date(Date.now() - 86400000).toISOString())
      .run();
    const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    auth.searchParams.set("client_id", client.id);
    auth.searchParams.set("redirect_uri", redirectUri);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", "openid email profile");
    auth.searchParams.set("state", state);
    auth.searchParams.set("nonce", nonce);
    auth.searchParams.set("prompt", "select_account");
    return redirect(auth.toString(), 302, {
      "Set-Cookie": `${STATE_COOKIE}=${state}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${secureFlag(request)}`,
    });
  }

  if (path === "/api/auth/google/callback" && method === "GET") {
    const origin = siteOrigin(env, request);
    const client = googleClient(env);
    const clearState = `${STATE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureFlag(request)}`;
    const fail = (reason) =>
      redirect(`${origin}${withParam("/", "sign_in", reason)}`, 303, { "Set-Cookie": clearState });
    if (!client) return redirect(`${origin}${withParam("/", "sign_in", "unavailable")}`, 303);
    const state = String(url.searchParams.get("state") ?? "");
    const code = String(url.searchParams.get("code") ?? "");
    // The state cookie proves the same browser that started the sign-in is the
    // one Google came back to (login CSRF); the row proves the values are ours.
    if (!state || !code || readCookie(request, STATE_COOKIE) !== state) return fail("failed");
    const row = await env.DB.prepare(
      "SELECT state, nonce, return_to, redirect_uri FROM shipsite_oauth_states WHERE state = ?1",
    )
      .bind(state)
      .first();
    if (!row) return fail("expired");
    await env.DB.prepare("DELETE FROM shipsite_oauth_states WHERE state = ?1").bind(state).run();
    let payload = null;
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({
          code,
          client_id: client.id,
          client_secret: client.secret,
          redirect_uri: row.redirect_uri,
          grant_type: "authorization_code",
        }),
      });
      const token = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !token?.id_token) throw new Error(token?.error ?? `google_token_${tokenResponse.status}`);
      payload = await verifyGoogleIdToken(token.id_token, client.id, row.nonce);
    } catch (error) {
      console.warn(`google-callback-failed: ${error?.message ?? error}`);
      return fail("failed");
    }
    const sub = String(payload?.sub ?? "").trim();
    const email = String(payload?.email ?? "").trim();
    if (!sub || !email || payload?.email_verified === false) return fail("failed");
    const at = nowIso();
    const visitor = visitorIdFrom(request);
    await env.DB.prepare(
      "INSERT INTO shipsite_users (sub, email, name, picture, visitor_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT(sub) DO UPDATE SET email = ?2, name = ?3, picture = ?4, updated_at = ?6",
    )
      .bind(sub, email, payload?.name ?? null, payload?.picture ?? null, visitor.id, at)
      .run();
    // A plan bought without signing in is kept on the checkout's email: signing
    // in with that email now moves it to the account, so the plan is found from
    // another device and can be cancelled from /account/.
    try {
      const guest = await env.DB.prepare(
        "SELECT tier, period, status, stripe_customer_id, stripe_subscription_id, current_period_end FROM guest_purchases WHERE email = ?1",
      )
        .bind(email.toLowerCase())
        .first();
      if (guest && TIERS[guest.tier] && guest.tier !== "free" && !["canceled", "expired", "refunded"].includes(String(guest.status))) {
        await ensureVisitor(env, visitor.id);
        await env.DB.prepare(
          "UPDATE visitors SET tier = ?2, plan_id = ?2, period = COALESCE(?3, period), status = 'active', stripe_customer_id = COALESCE(?4, stripe_customer_id), stripe_subscription_id = COALESCE(?5, stripe_subscription_id), current_period_end = COALESCE(?6, current_period_end), updated_at = ?7 WHERE id = ?1",
        )
          .bind(
            visitor.id,
            guest.tier,
            guest.period ?? "month",
            guest.stripe_customer_id ?? null,
            guest.stripe_subscription_id ?? null,
            guest.current_period_end ?? null,
            at,
          )
          .run();
        await recordSiteEvent(env, "guest_plan_claimed", "/api/auth/google/callback", { plan: guest.tier });
      }
    } catch (error) {
      console.warn(`guest-plan-claim-failed: ${error?.message ?? error}`);
    }
    const token = randomToken(32);
    const sessionId = `sess_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const maxAge = SESSION_DAYS * 86400;
    await env.DB.prepare(
      "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    )
      .bind(sessionId, await sha256Hex(token), sub, email, at, new Date(Date.now() + maxAge * 1000).toISOString())
      .run();
    const headers = new Headers({
      Location: `${origin}${safeReturnTo(row.return_to)}`,
      "Cache-Control": "no-store",
    });
    headers.append("Set-Cookie", clearState);
    headers.append("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secureFlag(request)}`);
    headers.append("Set-Cookie", `${HINT_COOKIE}=1; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag(request)}`);
    if (visitor.fresh) headers.append("Set-Cookie", visitorCookie(visitor.id));
    await recordSiteEvent(env, "sign_in", "/api/auth/google/callback", { provider: "google" });
    return new Response(null, { status: 303, headers });
  }

  if (path === "/api/auth/me" && method === "GET") {
    const session = await sessionFrom(request, env);
    if (!session) return json({ signedIn: false, error: "not_signed_in" }, 401, cookie);
    const plan = await planForAccount(env, [session.visitor_id, visitor.id]);
    return json(
      {
        signedIn: true,
        user: { email: session.user_email ?? "", name: session.name ?? null, picture: session.picture ?? null },
        plan: plan.plan,
        subscription: plan.subscription,
      },
      200,
      cookie,
    );
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?1").bind(await sha256Hex(token)).run();
    }
    const headers = new Headers({ "Cache-Control": "no-store" });
    headers.append("Set-Cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureFlag(request)}`);
    headers.append("Set-Cookie", `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag(request)}`);
    // A browser navigation lands on the home page; a fetch keeps the JSON.
    const wantsPage = !request.headers.get("x-requested-with") && (request.headers.get("accept") ?? "").includes("text/html");
    if (wantsPage) {
      headers.set("Location", `${siteOrigin(env, request)}/`);
      return new Response(null, { status: 303, headers });
    }
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  if ((path === "/api/contact" || path === "/api/_site/contact") && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email ?? "").trim();
    const message = String(body?.message ?? "").trim();
    if (!email || !message) return json({ error: "email_and_message_required" }, 400, cookie);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "email_invalid" }, 400, cookie);
    const id = `msg_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(id, url.pathname, JSON.stringify({ name: String(body?.name ?? "").slice(0, 120), email: email.slice(0, 200), message: message.slice(0, 4000) }), nowIso())
      .run();
    return json({ ok: true, stored: true, id }, 201, cookie);
  }

  if ((path === "/api/_site/events" || path === "/api/_site/event" || path === "/api/event") && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const name = String(body?.name ?? "").trim().slice(0, 60);
    if (!name) return json({ error: "name_required" }, 400, cookie);
    // Payments are the Worker's own record: a browser can send anything, and a
    // payment the page reported is no payment (owner-accounts.md, "Events").
    const RESERVED = ["purchase", "refund", "checkout_started", "checkout_completed", "trial_task"];
    if (RESERVED.includes(name)) return json({ error: "reserved_event" }, 400, cookie);
    const raw = body?.props && typeof body.props === "object" ? body.props : {};
    // First-party props only. The kit's entrance flag and probe marker are kept;
    // a version claim is kept only when it is a well-formed version id, so a
    // browser can never forge one (server writers take theirs from the env).
    const props = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value === undefined || value === null) continue;
      if (typeof value === "object") continue;
      props[key] = value;
    }
    if (typeof props.site_version_id !== "string" || !EVENT_VERSION_RE.test(props.site_version_id)) {
      delete props.site_version_id;
    }
    const pathname = String(body?.path ?? raw?.path ?? url.pathname ?? "/").slice(0, 300);
    const id = `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const occurredAt = nowIso();
    await ensureSchema(env);
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?1, ?2, ?3, ?4, ?5)",
    )
      .bind(id, name, pathname, JSON.stringify(props).slice(0, 4000), occurredAt)
      .run();
    return json({ ok: true, stored: true, id }, 201, cookie);
  }

  return json({ error: "not_found", path }, 404);
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

// ---- transport: the parts this Worker answers itself ----------------------

export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

export function referrerPolicyFor(requestUrl) {
  let host = "";
  try {
    host = new URL(requestUrl).hostname.toLowerCase();
  } catch {
    return "same-origin";
  }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

export function httpsRedirectFor(requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/"))
    ? "public, max-age=31536000, immutable"
    : null;
}

// A page asked for without its trailing slash answers 308 to the slash form.
// Files (a dot in the last segment) and API routes are left alone; a redirect
// the site's own code sends keeps its own status.
function stableJobIdFor(body, visitorId, dayKey, used) {
  const raw = body?.jobId;
  if (typeof raw === "string" && raw.length >= 1 && raw.length <= 80 && /^[A-Za-z0-9_.:-]+$/.test(raw)) return raw;
  return `${visitorId}:${dayKey}:${used}`;
}

export function slashRedirectFor(pathname, search, method) {
  if (method !== "GET" && method !== "HEAD") return null;
  if (pathname === "/" || pathname.endsWith("/")) return null;
  if (pathname.startsWith("/api/") || pathname.startsWith("/_next/") || pathname.startsWith("/__shipsite/")) return null;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (last.includes(".")) return null;
  return `${pathname}/${search}`;
}

// Production only: a static public page asked on the canonical host's alias
// (www. or the bare domain) answers with a permanent move to the canonical
// host. Never API, payment, auth or preview: production only, GET/HEAD only,
// plain page paths only, and never a URL that carries a session, payment or
// OAuth parameter. Anything uncertain (no configured origin, an odd host,
// a workers.dev/pages.dev/localhost canonical) is skipped.
export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// Production only: serve the exact cached public hashed CSS again when the
// deployed asset set no longer holds it (a 404 on a hashed stylesheet), and
// keep freshly served hashed CSS in the edge cache for that case. Cache work
// never blocks or changes a delivery; the caller applies the security headers
// to whatever response comes back.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) {
      return new Response(null, {
        status: httpsRedirectStatus(request.method),
        headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" },
      });
    }

    const preview = !isProduction(env);
    const noindex = (headers) => {
      if (preview) headers.set("X-Robots-Tag", "noindex, nofollow");
      return headers;
    };

    // Production answers its workers.dev host with a permanent move to the
    // site's own address (a preview never redirects).
    if (isProduction(env)) {
      const configured = String(env.NEXT_PUBLIC_SITE_URL ?? "").trim();
      if (configured) {
        const target = new URL(configured);
        if (target.host && target.host !== url.host && url.host.endsWith(".workers.dev")) {
          return new Response(null, {
            status: 301,
            headers: { Location: `${target.origin}${url.pathname}${url.search}`, "Cache-Control": "public, max-age=3600" },
          });
        }
      }
    }

    // The platform's two read-only modules first: the broker sign-in
    // (/api/_shipsite/*, /api/auth/config, /start, /callback) and the signed
    // /api/pay/relay. They answer nothing outside their own routes, so
    // /api/auth/me, /api/auth/logout and /api/pay/webhook below keep reaching
    // this site's own handlers.
    const authResponse = await handleShipsiteAuth(request, env, { projectId: env.SHIPSITE_PROJECT_ID });
    if (authResponse) return authResponse;

    const relayResponse = await handleShipsiteRelay(request, env, {
      projectId: env.SHIPSITE_PROJECT_ID,
      fulfill: (event, e) => fulfillStripeEvent(event, e, event?.data?.raw ?? "", "relay"),
    });
    if (relayResponse) return relayResponse;

    // Every /api/ route below is this Worker's own, with its own transport
    // headers, cache rules and noindex; the static asset binding never sees it.
    if (url.pathname.startsWith("/api/")) {
      let response;
      try {
        response = await handleApi(request, env, url);
      } catch (error) {
        console.error(`api_failed:${url.pathname}: ${error?.stack ?? error}`);
        response = json({ error: "internal_error" }, 500);
      }
      const headers = noindex(new Headers(response.headers));
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }

    // A static public page asked for on the canonical host's other spelling
    // (www. or bare) answers a permanent move to the canonical host. Runs in
    // production only, after the /api/ routes: API, auth, checkout and preview
    // hosts never redirect this way.
    const aliasRedirect = publicHostRedirect(request, env);
    if (aliasRedirect) {
      return new Response(null, {
        status: 301,
        headers: noindex(new Headers({ Location: aliasRedirect, "Cache-Control": "public, max-age=3600" })),
      });
    }

    const slash = slashRedirectFor(url.pathname, url.search, request.method);
    if (slash) {
      return new Response(null, {
        status: 308,
        headers: noindex(new Headers({ Location: slash, "Cache-Control": "public, max-age=3600" })),
      });
    }

    // Only restore the exact cached public hashed CSS on a production 404,
    // and keep the security headers below on every response it returns.
    let response = await env.ASSETS.fetch(request);
    response = await retainedStyle(request, response, env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(url.pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    else if ((headers.get("Content-Type") ?? "").includes("text/html")) headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");

    headers.set(
      "Content-Security-Policy",
      `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com; connect-src 'self' https://api.stripe.com https://www.google-analytics.com https://region1.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://*.clarity.ms https://static.cloudflareinsights.com https://cloudflareinsights.com https://plausible.io https://plausible.shipsolo.io; img-src 'self' data: blob: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com`,
    );
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    noindex(headers);

    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, {
      status,
      statusText: status === response.status ? response.statusText : "Permanent Redirect",
      headers,
    });
  },
};
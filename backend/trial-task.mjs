// Server-only settlement of one logical job into the site's event record
// (shipsite_events). The row id is deterministic — "evs_" + the first 16
// lowercase hex of SHA-256 of the UTF-8 JSON array
// ["trial_task", projectId, stableJobId] — so a retried claim of the same
// logical job deduplicates through INSERT OR IGNORE. Browsers never reach
// this module: it runs only inside the Worker, on the server's own export
// reservation, never from a page event.
//
// Unknown facts stay null: the site processes audio in the browser and buys
// nothing per job, so cost_micros (actual total USD millionths incl.
// retries) has no server-measurable value and is recorded as null.

const POLICY_KEY = "trial_task:covered_from";

function nowIso() {
  return new Date().toISOString();
}

export async function settleTrialTask(env, { stableJobId, access, outcome, costMicros = null, allowance = null, hit = 0 }) {
  if (!env?.DB) return false;
  const projectId = String(env.SHIPSITE_PROJECT_ID ?? "").trim();
  const job = String(stableJobId ?? "").trim();
  if (!projectId || !job) return false;
  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(["trial_task", projectId, job])),
    );
    const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const id = `evs_${hex.slice(0, 16)}`;
    // covered_from: the ISO moment since which measurement under this policy
    // is continuous and complete — the policy starts with the first settled
    // row, so it is stamped once and reported on every row.
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)")
      .bind(POLICY_KEY, nowIso(), nowIso())
      .run();
    const covered = await env.DB.prepare("SELECT value FROM settings WHERE key = ?1").bind(POLICY_KEY).first();
    const props = {
      access: access === "paid" ? "paid" : access === "free" ? "free" : null,
      outcome: outcome === "ok" ? "ok" : "error",
      cost_micros: typeof costMicros === "number" && Number.isFinite(costMicros) ? costMicros : null,
      allowance: typeof allowance === "number" && Number.isFinite(allowance) ? allowance : null,
      hit: hit ? 1 : 0,
      covered_from: covered?.value ?? null,
    };
    await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?1, 'trial_task', NULL, ?2, ?3)",
    )
      .bind(id, JSON.stringify(props), nowIso())
      .run();
    return true;
  } catch (error) {
    // Measurement must never break the visitor's export.
    console.error("trial_task settle failed", error);
    return false;
  }
}

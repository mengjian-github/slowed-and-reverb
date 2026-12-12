"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Me = {
  signedIn: boolean;
  signInReady: boolean;
  user: { email?: string; name?: string | null } | null;
  plan: "free" | "pro" | "studio";
  planName: string;
  status: string;
  period: string | null;
  priceUsd: number | null;
  subscription: boolean;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canCancel: boolean;
};

const STATUS_TEXT: Record<string, string> = {
  active: "Active",
  trialing: "In a trial",
  past_due: "Payment failed — update the card",
  canceled: "Cancelled",
  expired: "Ended",
  refunded: "Refunded",
  free: "Free plan",
};

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function money(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `$${value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)}`;
}

type VisitorLimits = {
  exportsPerDay: number;
  longestMinutes: number;
  versionsPerExport: number;
  bitDepth: number;
  savedPresets: number;
};

export default function AccountPanel() {
  const [me, setMe] = useState<Me | null>(null);
  const [limits, setLimits] = useState<VisitorLimits | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"cancel" | "refund" | "signout" | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundEmail, setRefundEmail] = useState("");
  const [refundMessage, setRefundMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/pay/me", { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as Me;
      setMe(data);
      setFailed(false);
      if (data.user?.email) setRefundEmail((current) => current || data.user?.email || "");
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    // The visitor's own plan limits come from GET /api/pay/plan — the same
    // numbers the Worker enforces — never from page copy.
    let live = true;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (live && data?.visitor?.limits) setLimits(data.visitor.limits as VisitorLimits);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [load]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const status = new URLSearchParams(window.location.search).get("checkout");
    if (status === "success") {
      setNotice({
        tone: "ok",
        text: "Payment received. Your plan is active on this browser — the lists here show what it allows.",
      });
    }
  }, []);

  const cancel = useCallback(async () => {
    setBusy("cancel");
    setNotice(null);
    try {
      const response = await fetch("/api/pay/cancel", { method: "POST", headers: { accept: "application/json" } });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; currentPeriodEnd?: string | null };
      if (!response.ok || !data.ok) throw new Error(data.error ?? String(response.status));
      setNotice({
        tone: "ok",
        text: data.currentPeriodEnd
          ? `Cancelled. Pro or Studio keeps working until ${formatDate(data.currentPeriodEnd)} and then stops — nothing renews.`
          : "Cancelled. Nothing renews; the plan stops at the end of the period you paid for.",
      });
      await load();
    } catch {
      setNotice({ tone: "error", text: "The cancellation did not go through. Try again, or write to us through the contact form." });
    } finally {
      setBusy(null);
    }
  }, [load]);

  const requestRefund = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setBusy("refund");
      setNotice(null);
      try {
        const response = await fetch("/api/pay/refund", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ email: refundEmail, message: refundMessage }),
        });
        const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!response.ok || !data.ok) throw new Error(data.error ?? String(response.status));
        setRefundOpen(false);
        setRefundMessage("");
        setNotice({
          tone: "ok",
          text: "Refund request sent. We answer at the email address on the receipt, and the money goes back to the card that paid it.",
        });
      } catch {
        setNotice({ tone: "error", text: "The request did not send. Check the email address and try again, or use the contact form." });
      } finally {
        setBusy(null);
      }
    },
    [refundEmail, refundMessage],
  );

  const signOut = useCallback(async () => {
    setBusy("signout");
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/";
    }
  }, []);

  if (failed) {
    return (
      <section className="account-card" aria-live="polite">
        <p>
          The account panel could not load. Your plan is untouched: it is kept on the email on your receipt, so signing in with that address restores it. Reload the page, or write to us
          through the <Link href="/contact/">contact form</Link>.
        </p>
      </section>
    );
  }

  if (!me) {
    return (
      <section className="account-card" aria-live="polite">
        <p className="account-muted">Checking this browser for a plan…</p>
      </section>
    );
  }

  const renewal = formatDate(me.currentPeriodEnd);
  const price = money(me.priceUsd);

  return (
    <section className="account-card" aria-live="polite">
      {notice ? (
        <p className="form-status" data-tone={notice.tone}>
          {notice.text}
        </p>
      ) : null}

      {me.signedIn ? (
        <>
          <div className="account-row">
            <div>
              <p className="account-label">Signed in as</p>
              <p className="account-value">{me.user?.email || me.user?.name || "your Google account"}</p>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => void signOut()} disabled={busy === "signout"}>
              {busy === "signout" ? "Signing out…" : "Sign out"}
            </button>
          </div>

          <div className="account-plan">
            <p className="account-label">Current plan</p>
            <p className="account-plan-name">{me.planName}</p>
            <p className="account-muted">
              {me.plan === "free"
                ? limits
                  ? `Free: ${limits.exportsPerDay} exports a day, tracks up to ${limits.longestMinutes} minutes, ${limits.versionsPerExport} version per export and a ${limits.bitDepth}-bit WAV download.`
                  : "Free: ten exports a day, tracks up to ten minutes, one version per export and a 16-bit WAV download."
                : [price ? `${price}${me.period === "year" ? " a year" : " a month"}` : null, STATUS_TEXT[me.status] ?? me.status]
                    .filter(Boolean)
                    .join(" · ")}
            </p>
            {me.plan !== "free" && renewal ? (
              <p className="account-muted">
                {me.cancelAtPeriodEnd ? `Ends on ${renewal} — no further payment.` : `Renews on ${renewal}.`}
              </p>
            ) : null}
          </div>

          <div className="account-actions">
            {me.plan === "free" ? (
              <Link className="btn btn-primary" href="/pricing/">
                See Pro and Studio
              </Link>
            ) : null}
            {me.subscription && me.cancelAtPeriodEnd ? null : me.subscription ? (
              <button type="button" className="btn btn-secondary" onClick={() => void cancel()} disabled={busy === "cancel"}>
                {busy === "cancel" ? "Cancelling…" : "Cancel subscription"}
              </button>
            ) : null}
            {me.subscription ? (
              <a className="btn btn-quiet" href="/api/pay/portal">
                Manage billing
              </a>
            ) : null}
            <button type="button" className="btn btn-secondary" onClick={() => setRefundOpen((open) => !open)}>
              Ask for a refund
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="account-label">Sign in</p>
          <p className="account-muted">
            Sign in with Google to see the plan this account holds, cancel the renewal or ask for a refund. Buying does not need an
            account: the browser that pays keeps the plan.
          </p>
          {me.signInReady ? (
            <div className="account-actions">
              <a className="btn btn-primary" href="/api/auth/google/start?returnTo=%2Faccount%2F" data-shipsite-google-login="true">
                Sign in with Google
              </a>
            </div>
          ) : (
            <p className="account-muted">
              Google sign-in is being connected. Nothing you paid for is lost meanwhile: the plan is kept on the email on your receipt, so signing in with that address restores it, with its
              exports.
            </p>
          )}
          {me.plan !== "free" ? (
            <p className="account-muted">
              This browser holds the {me.planName} plan{renewal ? `, renewing on ${renewal}` : ""}. Signing in on this browser keeps it
              under your account.
            </p>
          ) : limits ? (
            <p className="account-muted">
              This browser runs the Free plan: {limits.exportsPerDay} exports a day, tracks up to {limits.longestMinutes} minutes,{" "}
              {limits.versionsPerExport} version per export and a {limits.bitDepth}-bit WAV download.
            </p>
          ) : null}
        </>
      )}

      <div className="account-refund">
        <p className="account-label">Full refund within 7 days · Cancel anytime</p>
        {refundOpen ? (
          <form className="account-form" onSubmit={(event) => void requestRefund(event)}>
            <div className="field">
              <label htmlFor="refund-email">Email on the receipt</label>
              <input
                id="refund-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={refundEmail}
                onChange={(event) => setRefundEmail(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="refund-message">What went wrong</label>
              <textarea
                id="refund-message"
                name="message"
                rows={3}
                value={refundMessage}
                onChange={(event) => setRefundMessage(event.target.value)}
              />
              <p className="hint">A sentence is enough. The plan you are on and the date of the charge are filled in for you.</p>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy === "refund"}>
              {busy === "refund" ? "Sending…" : "Send refund request"}
            </button>
          </form>
        ) : (
          <p className="account-muted">
            One request inside 7 days of a charge and the money goes back to the card that paid it. Use the button above, or the{" "}
            <Link href="/refunds/">refunds page</Link> to read the rule first.
          </p>
        )}
      </div>
    </section>
  );
}
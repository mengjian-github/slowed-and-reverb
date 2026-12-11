"use client";

import { useEffect, useState } from "react";
import { Rich } from "@/components/site/Rich";
import type { UiStrings } from "@/lib/ui-strings";

export type PlanCard = {
  id: string;
  name: string;
  price: string;
  /** The regular price shown struck beside an intro price, so the discount reads as one. */
  wasPrice?: string;
  period: string;
  note: string;
  summary: string;
  points: string[];
  ctaLabel: string;
  ctaHref: string;
  /** True for a paid plan: its call to action starts the site's own Stripe checkout. */
  checkout?: boolean;
  recommended?: boolean;
};

/** Messages for what the Worker sends back after a checkout or portal attempt. */
function noticeFor(params: URLSearchParams): string | null {
  const fromPortal = params.has("portal");
  const status = params.get(fromPortal ? "portal" : "checkout");
  if (!status) return null;
  if (fromPortal) {
    if (status === "unavailable") {
      return "No paid plan is linked to this browser yet. The plan follows the browser that bought it: subscribe above, or sign in on the account page with the Google address you paid with.";
    }
    return "The billing portal did not open. Try again in a moment, or send us the email on your receipt through the contact form.";
  }
  switch (status) {
    case "success":
      return "Payment received — the plan is unlocked in this browser.";
    case "cancelled":
      return "Checkout was cancelled. Nothing was charged.";
    case "invalid":
      return "That link did not name a plan we sell. Pick a plan below.";
    case "unavailable":
      return "Checkout is not open for that plan right now. Pick another plan, or use the free plan below.";
    default:
      return "Checkout did not open. Try again in a moment, or use the contact form.";
  }
}

function PlanGrid({
  cards,
  strings,
  label,
  hidden,
}: {
  cards: PlanCard[];
  strings: UiStrings;
  label: string;
  hidden: boolean;
}) {
  return (
    <div className="plans" role="list" aria-label={label} hidden={hidden}>
      {cards.map((plan) => {
        const paid = plan.checkout ?? plan.ctaHref.startsWith("/api/pay/checkout");
        return (
          <article
            className="plan"
            key={plan.id}
            role="listitem"
            data-recommended={plan.recommended ? "true" : undefined}
          >
            <header className="plan-head">
              <h3 className="plan-name">{plan.name}</h3>
              {plan.recommended ? <span className="plan-badge">Best value</span> : null}
            </header>
            <p className="plan-price">
              {plan.wasPrice ? <s className="plan-was">{plan.wasPrice}</s> : null}
              <span className="plan-amount">{plan.price}</span>
              <span className="plan-period">{plan.period}</span>
            </p>
            <p className="plan-note">
              <Rich text={plan.note} />
            </p>
            <p className="plan-summary">{plan.summary}</p>
            <ul className="plan-points">
              {plan.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <a
              className={plan.recommended ? "btn btn-primary" : "btn btn-secondary"}
              href={plan.ctaHref}
              data-shipsite-checkout={paid ? "true" : undefined}
              data-product={paid ? plan.id : undefined}
            >
              {plan.ctaLabel}
            </a>
          </article>
        );
      })}
    </div>
  );
}

export function PlanEntryOffer() {
  // The allowances sentence comes from GET /api/pay/plan — the same numbers the
  // Worker enforces — never from page copy; render nothing of it until the
  // fetch answers. The owner's intro-offer line is copy and stays verbatim.
  const [limits, setLimits] = useState<null | {
    plans: { id: string; price: number; exportsPerDay: number; longestMinutes: number; versionsPerExport: number; bitDepth: number; savedPresets: number }[];
    visitor: { plan: string };
  }>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (live && data?.plans?.length) setLimits(data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const byId = (id: string) => limits?.plans.find((plan) => plan.id === id);

  return (
    <p className="plan-entry-offer">
      <strong>$1 for the first month, then $6 a month on Pro — new customers only.</strong>{" "}
      {limits
        ? [
            byId("free") &&
              `Free gives ${byId("free")!.exportsPerDay} exports a day, ${byId("free")!.longestMinutes}-minute tracks, ${byId("free")!.versionsPerExport} version and a ${byId("free")!.bitDepth}-bit WAV`,
            byId("pro") &&
              `Pro gives ${byId("pro")!.exportsPerDay} exports a day, ${byId("pro")!.longestMinutes}-minute tracks, ${byId("pro")!.versionsPerExport} versions, a ${byId("pro")!.bitDepth}-bit WAV and ${byId("pro")!.savedPresets} saved presets`,
            byId("studio") &&
              `Studio, $${byId("studio")!.price} a month, gives ${byId("studio")!.exportsPerDay} exports a day, ${byId("studio")!.longestMinutes}-minute tracks and ${byId("studio")!.savedPresets} saved presets`,
          ]
            .filter(Boolean)
            .join("; ")
            .concat(".")
        : null}
    </p>
  );
}

export function PricingPlans({
  monthly,
  annual,
  strings,
}: {
  monthly: PlanCard[];
  annual: PlanCard[];
  strings: UiStrings;
}) {
  const [yearly, setYearly] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [results, setResults] = useState<number | null>(null);
  const [abandoned, setAbandoned] = useState<{ plan: string; period: string | null } | null>(null);
  const [recoverDismissed, setRecoverDismissed] = useState(false);

  useEffect(() => {
    setNotice(noticeFor(new URLSearchParams(window.location.search)));
  }, []);

  // The trust line reads the real count of the tool's results in the last 7
  // days (zero is shown as zero); the recovery line reads the plan this
  // browser left open, once, and never again after "No thanks".
  useEffect(() => {
    let alive = true;
    fetch("/api/stats/results")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && typeof d.results === "number") setResults(d.results);
      })
      .catch(() => {});
    fetch("/api/pay/abandoned")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.plan) setAbandoned({ plan: d.plan, period: d.period });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const recoveryCard = abandoned
    ? [...monthly, ...annual].find(
        (card) =>
          card.id === abandoned.plan &&
          (abandoned.period === "year" ? card.ctaHref.includes("period=year") : !card.ctaHref.includes("period=year")),
      ) ??
      [...monthly, ...annual].find((card) => card.id === abandoned.plan)
    : null;

  const dismissRecovery = () => {
    setRecoverDismissed(true);
    setAbandoned(null);
    fetch("/api/pay/abandoned", { method: "POST" }).catch(() => {});
  };

  return (
    <div className="plan-block">
      {recoveryCard && !recoverDismissed ? (
        <div className="plan-recovery" role="status">
          <p>
            You left the {recoveryCard.name} checkout open — {recoveryCard.price}
            {recoveryCard.period ? ` ${recoveryCard.period}` : ""}. Pick up where you stopped:
          </p>
          <p className="plan-recovery-actions">
            <a className="btn btn-primary" href={recoveryCard.ctaHref} data-shipsite-checkout="true">
              Resume checkout
            </a>
            <button type="button" className="btn btn-quiet" onClick={dismissRecovery}>
              No thanks
            </button>
          </p>
        </div>
      ) : null}
      <div className="plan-toggle">
        <div className="plan-period-switch" role="group" aria-label="Billing period">
          <button
            type="button"
            className="plan-switch"
            aria-pressed={!yearly}
            data-active={!yearly}
            onClick={() => setYearly(false)}
          >
            {strings.perMonth}
          </button>
          <button
            type="button"
            className="plan-switch"
            aria-pressed={yearly}
            data-active={yearly}
            onClick={() => setYearly(true)}
          >
            {strings.perYear}
          </button>
        </div>
      </div>

      {notice ? (
        <p className="plan-notice" role="status">
          {notice}
        </p>
      ) : null}

      {/* Both billing periods stay in the HTML: the switch only picks which set
          is shown, so every plan the site sells has its own checkout link. */}
      <PlanGrid cards={monthly} strings={strings} label={strings.perMonth} hidden={yearly} />
      <PlanGrid cards={annual} strings={strings} label={strings.perYear} hidden={!yearly} />

      {/* Real proof and the terms of the offer, read from the site's own data:
          the results count is the honest 7-day number (including zero). */}
      <p className="plan-proof">
        {results === null
          ? "Songs slowed on this site, last 7 days: see the tool."
          : `${results} ${results === 1 ? "song" : "songs"} slowed on this site in the last 7 days.`}
      </p>
      <p className="plan-terms">
        Full refund within 7 days of any charge · Cancel anytime from your{" "}
        <a href="/account/">account page</a> — <a href="/refunds/">refund policy</a>.
      </p>

      <p className="plan-manage">
        Already on Pro or Studio?{" "}
        <a className="plan-manage-link" href="/api/pay/portal" data-shipsite-billing-portal="true">
          Manage or cancel your plan
        </a>{" "}
        in Stripe&rsquo;s billing portal, where you change the card, see the next charge or stop
        the renewal. Nothing to install and no email needed while this browser still holds the
        plan.
      </p>

      {/* A guest purchase is kept on the email typed at checkout, so signing in
          with that address brings the plan to the account on any device. For a
          receipt address the buyer cannot sign in with, the contact form with
          the receipt's order id is the way back. */}
      <p className="plan-manage plan-restore">
        Paid without signing in?{" "}
        <a
          className="plan-manage-link"
          href="/api/auth/google/start?returnTo=%2Faccount%2F"
          data-shipsite-restore-purchase="true"
        >
          Restore your purchase
        </a>{" "}
        by signing in with the email on your Stripe receipt: the plan moves to that account and
        follows you to another device, where you can also cancel it. Paid with an address you cannot
        sign in with? Send the receipt&rsquo;s order id through the{" "}
        <a className="plan-manage-link" href="/contact/">
          contact form
        </a>{" "}
        and it is moved by hand.
      </p>
    </div>
  );
}
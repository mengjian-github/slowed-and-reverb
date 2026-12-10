"use client";

import { useState } from "react";
import { Rich } from "@/components/site/Rich";
import type { UiStrings } from "@/lib/ui-strings";

export type PlanCard = {
  id: string;
  name: string;
  price: string;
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
  const cards = yearly ? annual : monthly;

  return (
    <div className="plan-block">
      <div className="plan-toggle" role="group" aria-label="Billing period">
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

      <div className="plans">
        {cards.map((plan) => (
          <article
            className="plan"
            key={plan.id}
            data-recommended={plan.recommended ? "true" : undefined}
          >
            <header className="plan-head">
              <h3>{plan.name}</h3>
              {plan.recommended ? <span className="plan-badge">Best value</span> : null}
            </header>
            <p className="plan-price">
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
              data-shipsite-checkout={plan.ctaHref?.startsWith("/api/pay/checkout") ? "true" : undefined}
            >
              {plan.ctaLabel}
            </a>
          </article>
        ))}
      </div>
    </div>
  );
}
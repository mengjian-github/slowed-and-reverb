"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { PLANS, checkoutHref, checkoutPlan, type Plan } from "@/lib/pricing";

// The three plans side by side, with the month/year switch above them. Both
// price sets are in the HTML; the switch only decides which one is on screen,
// so a visitor who never touches it still reads a price.
type Props = {
  strings: UiStrings;
  /** One line per plan, in the order Free, Pro month, Pro year, Studio month, Studio year. */
  descriptions: string[];
};

function Price({ plan, cycle }: { plan: Plan; cycle: "month" | "year" }) {
  return (
    <div className="plan-price-view" data-cycle={cycle}>
      <p className="plan-price">
        <span>{plan.price[cycle]}</span>
        <span className="per">{plan.per[cycle]}</span>
      </p>
      <p className="plan-terms">
        {plan.strike[cycle] ? (
          <>
            <s aria-label={`regular price ${plan.strike[cycle]}`}>{plan.strike[cycle]}</s>{" "}
          </>
        ) : null}
        {plan.terms[cycle]}
      </p>
    </div>
  );
}

function Cta({ plan, cycle, strings }: { plan: Plan; cycle: "month" | "year"; strings: UiStrings }) {
  if (plan.id === "free") {
    return (
      <a className="plan-cta is-free" href="/#tool">
        {strings.planCtaFree}
      </a>
    );
  }
  const tier = checkoutPlan(plan, cycle);
  return (
    <a
      className="plan-cta"
      href={checkoutHref(tier)}
      data-shipsite-checkout
      data-product={tier}
    >
      {strings.planCtaCheckout.replace("{plan}", plan.name)}
    </a>
  );
}

export function PricingTiers({ strings, descriptions }: Props) {
  const [cycle, setCycle] = useState<"month" | "year">("month");

  return (
    <div className="tiers" data-billing={cycle}>
      <div className="billing" role="group" aria-label={strings.planBillingAria}>
        <button type="button" aria-pressed={cycle === "month"} onClick={() => setCycle("month")}>
          {strings.planMonthly}
        </button>
        <button type="button" aria-pressed={cycle === "year"} onClick={() => setCycle("year")}>
          {strings.planYearly}
        </button>
      </div>

      <div className="plans">
        {PLANS.map((plan, index) => {
          const offset = index === 0 ? 0 : index === 1 ? 1 : 3;
          return (
            <article
              key={plan.id}
              className={`plan${plan.featured ? " is-featured" : ""}`}
              data-plan={plan.id}
            >
              <div className="plan-head">
                <h3 className="plan-name">{plan.name}</h3>
                {plan.featured ? <p className="plan-badge">{strings.planFeatured}</p> : null}
              </div>

              <Price plan={plan} cycle={cycle} />

              <p className="plan-for">{descriptions[offset] ?? ""}</p>

              <ul className="plan-list">
                {plan.entitlements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>

              <p className="plan-specs">
                {plan.limits.exportsPerDay} exports a day · {plan.limits.trackMinutes}-minute
                tracks · {plan.limits.formats}
                {plan.limits.presets > 0 ? ` · ${plan.limits.presets} saved presets` : null}
              </p>

              <div className="plan-cta-view" data-cycle="month">
                <Cta plan={plan} cycle="month" strings={strings} />
              </div>
              <div className="plan-cta-view" data-cycle="year">
                <Cta plan={plan} cycle="year" strings={strings} />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default PricingTiers;
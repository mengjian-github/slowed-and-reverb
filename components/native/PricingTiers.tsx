"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { PLANS, type Plan } from "@/lib/pricing";

// The three plans side by side, with the month/year switch above them. Both
// price sets are in the HTML and the switch only decides which set is on
// screen. The site launches free first: Free links to the tool, Pro and Studio
// show their price and their list with a "Coming soon" status in place of a buy
// control (owner-accounts.md). The change that opens sign-in and payments adds
// that control, carrying data-shipsite-checkout and its /api/pay/checkout href.
//
// Pro is the entry offer: $1 for the first month for a new customer, then the
// regular price, so its block leads with the intro and keeps the regular price
// struck through beside it.
type Cycle = "month" | "year";

const CYCLES: Cycle[] = ["month", "year"];

type Props = {
  strings: UiStrings;
  /** One line per plan, in the order Free, Pro month, Pro year, Studio month, Studio year. */
  descriptions: string[];
};



function Price({ plan, cycle }: { plan: Plan; cycle: Cycle }) {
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

function Cta({ plan, strings }: { plan: Plan; strings: UiStrings }) {
  if (plan.id === "free") {
    return (
      <a className="plan-cta is-free" href="/#tool">
        {strings.planCtaFree}
      </a>
    );
  }
  // The site launches free first: the paid plans keep their price and their list on this page, but nothing buys
  // them yet, so there is no buy control at all (owner-accounts.md). The change that opens sign-in and payments
  // puts the buy link back here, carrying data-shipsite-checkout, data-product and its /api/pay/checkout href.
  return (
    <p className="plan-cta is-soon" data-shipsite-soon="">
      {strings.planComingSoon}
    </p>
  );
}

export function PricingTiers({ strings, descriptions }: Props) {
  const [cycle, setCycle] = useState<Cycle>("month");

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

              {CYCLES.map((c) => (
                <div className="plan-cycle" data-cycle={c} key={`price-${c}`}>
                  <Price plan={plan} cycle={c} />
                </div>
              ))}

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

              {plan.id === "free" ? (
                <Cta plan={plan} strings={strings} />
              ) : (
                CYCLES.map((c) => (
                  <div className="plan-cycle" data-cycle={c} key={`cta-${c}`}>
                    <Cta plan={plan} strings={strings} />
                  </div>
                ))
              )}
            </article>
          );
        })}
      </div>

      <p className="plan-soon-note">{strings.planComingSoonNote}</p>
    </div>
  );
}

export default PricingTiers;
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, SectionBody } from "./Sections";
import { PlanEntryOffer, PricingPlans, type PlanCard } from "./PricingPlans";
import { formatUpdated } from "@/lib/format-updated";

// Prices are the pricing contract's own numbers. Each card states the price
// and what the plan changes for the visitor; the numeric limits (exports a
// day, longest track, versions, presets, bit depth) are stated once, in the
// comparison table below the cards, so no limit is claimed twice.
const MONTHLY: PlanCard[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "forever",
    note: "No account and no card.",
    summary: "Slow a song and export it before you decide about paying.",
    points: [
      "The whole song, never a preview clip",
      "Slowed, sped up, nightcore and daycore from one panel",
      "Three seconds before each export starts, then the whole file",
    ],
    ctaLabel: "Slow a song free",
    ctaHref: "/",
  },
  {
    id: "pro",
    name: "Pro",
    price: "$2.99",
    period: "first month",
    note: "Then $6.49 a month. New customers only.",
    summary: "For finishing whole tracks, not a verse.",
    points: [
      "One pass writes the version you post — no second export",
      "A commercial licence for the file you post",
      "Presets that bring a whole look back in one click",
    ],
    ctaLabel: "Get Pro — $2.99 first month, then $6.49/month",
    ctaHref: "/api/pay/checkout?plan=pro",
    recommended: true,
  },
  {
    id: "studio",
    name: "Studio",
    price: "$11.99",
    period: "a month",
    note: "Cancel before the next renewal date.",
    summary: "For long mixes and full DJ sets.",
    points: [
      "Several videos in one evening, without hitting a ceiling",
      "Presets for every project, so a client's look comes back in one click",
      "The commercial licence that covers a client upload",
    ],
    ctaLabel: "Get Studio — $11.99 a month",
    ctaHref: "/api/pay/checkout?plan=studio",
  },
];

const ANNUAL: PlanCard[] = [
  MONTHLY[0],
  {
    id: "pro-annual",
    name: "Pro yearly",
    price: "$64.90",
    period: "a year",
    note: "$5.41 a month, billed once — $12.98 less than twelve months at the regular $6.49 monthly price; against the intro year ($2.99 first month, then $6.49 a month), it is $9.48 less.",
    summary: "The Pro limits, paid once for the year.",
    points: MONTHLY[1].points,
    ctaLabel: "Get Pro yearly — $64.90 a year",
    ctaHref: "/api/pay/checkout?plan=pro-annual",
    recommended: true,
  },
  {
    id: "studio-annual",
    name: "Studio yearly",
    price: "$119.90",
    period: "a year",
    note: "$9.99 a month, billed once — $23.98 less than twelve months at the regular $11.99 monthly price.",
    summary: "A year of long exports and full sets.",
    points: MONTHLY[2].points,
    ctaLabel: "Get Studio yearly — $119.90 a year",
    ctaHref: "/api/pay/checkout?plan=studio-annual",
  },
];

const COMPARE: { label: string; free: string; pro: string; studio: string }[] = [
  { label: "Exports a day", free: "10", pro: "200", studio: "600" },
  { label: "Longest track", free: "10 minutes", pro: "30 minutes", studio: "60 minutes" },
  { label: "Versions per export", free: "1", pro: "4", studio: "4" },
  { label: "Saved presets", free: "—", pro: "20", studio: "100" },
  { label: "Download", free: "16-bit WAV", pro: "24-bit WAV", studio: "24-bit WAV" },
];

export function PricingPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const plansSection = content.sections.find((section) => section.id === "plans");
  const otherSections = content.sections.filter((section) => section.id !== "plans");
  const comparison = otherSections.find((section) => section.id === "comparison");
  const rest = otherSections.filter((section) => section.id !== "comparison");

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/pricing/" />
      <main id="main" className="site-main">
        <div className="doc-head price-head">
          <h1>{content.h1}</h1>
          <p className="doc-lede">
            <Rich text={content.heroText} />
          </p>
        </div>
        {content.updated ? (
          <p className="page-updated">
            Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
          </p>
        ) : null}

        {plansSection ? (
          <section className="section" id="plans">
            <h2>{plansSection.title}</h2>
            <p className="section-lede">
              <Rich text={plansSection.body} />
            </p>
            {/* The entry offer, the free limit and what each paid plan adds, in the
                pricing contract's own numbers, before the cards ask for a card.
                The allowances render from GET /api/pay/plan, not this page's copy. */}
            <PlanEntryOffer />
            <PricingPlans monthly={MONTHLY} annual={ANNUAL} strings={strings} />
            {plansSection.items?.length ? (
              <ul className="item-list plan-notes">
                {plansSection.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>
                      <Rich text={item.body ?? ""} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {comparison ? (
          <section className="section" id="comparison">
            <h2>{comparison.title}</h2>
            <p className="section-lede">
              <Rich text={comparison.body} />
            </p>
            <div className="table-wrap">
              <table className="compare">
                <caption>{comparison.table?.caption ?? comparison.title}</caption>
                <thead>
                  <tr>
                    <th scope="col">Limit</th>
                    <th scope="col">Free</th>
                    <th scope="col">Pro</th>
                    <th scope="col">Studio</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.free}</td>
                      <td>{row.pro}</td>
                      <td>{row.studio}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
          </section>
        ) : null}

        {rest.map((section) => (
          <section className="section" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            <SectionBody section={section} />
            {/* In the billing section the manage callout runs straight into the
                table of where each plan action happens, so the screen holding
                the manage text always has a table to land on; the prose and
                both tables still render, none of it twice. */}
            {section.id === "billing-and-cancellation" ? (
              <>
                <p className="plan-manage">
                  Already on Pro or Studio?{" "}
                  <a className="plan-manage-link" href="/api/pay/portal" data-shipsite-billing-portal="true">
                    Manage or cancel your plan
                  </a>{" "}
                  in Stripe&rsquo;s billing portal, where you change the card, see the next charge or
                  stop the renewal. Nothing to install and no email needed while this browser still
                  holds the plan.
                </p>
                <div className="ss-scroll">
                  <table className="data-table">
                    <caption>Where each plan action happens</caption>
                    <thead>
                      <tr>
                        <th scope="col">What you need</th>
                        <th scope="col">Where</th>
                        <th scope="col">What it does</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Change card, see next charge, stop the renewal</td>
                        <td><a className="plan-manage-link" href="/api/pay/portal" data-shipsite-billing-portal="true">Stripe billing portal</a></td>
                        <td>Opens straight from this browser while it still holds the plan</td>
                      </tr>
                      <tr>
                        <td>Move a guest purchase onto an account</td>
                        <td><a className="plan-manage-link" href="/api/auth/google/start?returnTo=%2Faccount%2F" data-shipsite-restore-purchase="true">Sign in with the receipt email</a></td>
                        <td>The plan follows the email on your Stripe receipt</td>
                      </tr>
                      <tr>
                        <td>A receipt email you cannot sign in with</td>
                        <td><a className="plan-manage-link" href="/contact/">Contact form</a></td>
                        <td>Send the receipt&rsquo;s order id and it is moved by hand</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {/* A guest purchase is kept on the email typed at checkout, so
                    signing in with that address brings the plan to the account
                    on any device. */}
                <p className="plan-manage plan-restore">
                  Paid without signing in?{" "}
                  <a
                    className="plan-manage-link"
                    href="/api/auth/google/start?returnTo=%2Faccount%2F"
                    data-shipsite-restore-purchase="true"
                  >
                    Restore your purchase
                  </a>{" "}
                  by signing in with the email on your Stripe receipt: the plan moves to that account
                  and follows you to another device, where you can also cancel it. Paid with an
                  address you cannot sign in with? Send the receipt&rsquo;s order id through the{" "}
                  <a className="plan-manage-link" href="/contact/">
                    contact form
                  </a>{" "}
                  and it is moved by hand.
                </p>
              </>
            ) : null}
          </section>
        ))}

        <Faq entries={content.faq} />
        <Closing
          title="Hear it before you pay for it"
          body="The free plan runs the same tool, in the same tab, with the same export."
          actionLabel={strings.slowASong}
          actionHref="/#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, SectionBody } from "./Sections";
import { PricingPlans, type PlanCard } from "./PricingPlans";

// Prices, limits and formats are the pricing contract's own numbers.
const MONTHLY: PlanCard[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    period: "forever",
    note: "No account and no card.",
    summary: "Slow a song and export it before you decide about paying.",
    points: [
      "10 exports a day",
      "Tracks up to 10 minutes",
      "One version per export",
      "16-bit WAV download",
    ],
    ctaLabel: "Slow a song free",
    ctaHref: "/",
  },
  {
    id: "pro",
    name: "Pro",
    price: "$1",
    period: "first month",
    note: "Then $6 a month. New customers only.",
    summary: "For finishing whole tracks, not a verse.",
    points: [
      "200 exports a day",
      "Tracks up to 30 minutes",
      "Four versions per export",
      "24-bit WAV and saved presets",
    ],
    ctaLabel: "Get Pro — $1 first month",
    ctaHref: "/api/pay/checkout?plan=pro",
    recommended: true,
  },
  {
    id: "studio",
    name: "Studio",
    price: "$12",
    period: "a month",
    note: "Cancel before the next renewal date.",
    summary: "For long mixes and full DJ sets.",
    points: [
      "600 exports a day",
      "Tracks up to 60 minutes",
      "Four versions per export",
      "24-bit WAV and saved presets",
    ],
    ctaLabel: "Get Studio — $12 a month",
    ctaHref: "/api/pay/checkout?plan=studio",
  },
];

const ANNUAL: PlanCard[] = [
  MONTHLY[0],
  {
    id: "pro-yearly",
    name: "Pro yearly",
    price: "$60",
    period: "a year",
    note: "$5 a month, billed once — 17% below twelve monthly payments.",
    summary: "The Pro limits, paid once for the year.",
    points: [
      "200 exports a day",
      "Tracks up to 30 minutes",
      "Four versions per export",
      "24-bit WAV and saved presets",
    ],
    ctaLabel: "Get Pro yearly — $60",
    ctaHref: "/api/pay/checkout?plan=pro&period=year",
    recommended: true,
  },
  {
    id: "studio-yearly",
    name: "Studio yearly",
    price: "$120",
    period: "a year",
    note: "$10 a month, billed once — $24 less than twelve monthly payments.",
    summary: "A year of long exports and full sets.",
    points: [
      "600 exports a day",
      "Tracks up to 60 minutes",
      "Four versions per export",
      "24-bit WAV and saved presets",
    ],
    ctaLabel: "Get Studio yearly — $120",
    ctaHref: "/api/pay/checkout?plan=studio&period=year",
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

        {plansSection ? (
          <section className="section" id="plans">
            <h2>{plansSection.title}</h2>
            <p className="section-lede">
              <Rich text={plansSection.body} />
            </p>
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
            {comparison.table?.lastCheckedAt ? (
              <p className="table-check">
                Checked{" "}
                <time dateTime={comparison.table.lastCheckedAt}>
                  {comparison.table.lastCheckedAt}
                </time>
              </p>
            ) : null}
          </section>
        ) : null}

        {rest.map((section) => (
          <section className="section" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            <SectionBody section={section} />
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
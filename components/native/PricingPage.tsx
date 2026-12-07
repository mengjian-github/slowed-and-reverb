import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { PricingTiers } from "./PricingTiers";
import { Faq, SectionBlock } from "./PageSections";
import { RichText } from "./RichText";

// The plans the visitor came to compare: the price they pay today as the big
// number, the switch above them, the comparison table and the billing answers
// below. The plan section keeps its place in the content order — its cards are
// the section's own items, drawn as cards.
type Item = { title?: string; label?: string; body?: string; value?: string };

function describe(item: unknown): string {
  const o = (item ?? {}) as Item;
  return o.body ?? o.value ?? o.title ?? "";
}

export function PricingPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const language = config.language ?? "en";
  const sections = content.sections ?? [];
  const planSection = sections.find((section) => section.id === "plans");
  const descriptions = (planSection?.items ?? []).map(describe);
  const hasClosing = sections.some((section) => section.id === "closing");

  return (
    <>
      <SiteHeader config={config} language={language} currentPath={route.path} />
      <main>
        <div className="wrap page-head pricing-head">
          <h1>{content.h1}</h1>
          <p className="lede">
            <RichText text={content.heroText} />
          </p>
        </div>

        <div className="wrap pricing-body">
          {sections.map((section) =>
            section.id === "plans" ? (
              <section className="sec plans-sec" id={section.id} key={section.id} aria-labelledby="plans-h">
                <div className="sec-head">
                  <h2 id="plans-h">{section.title}</h2>
                  {section.body ? (
                    <p className="prose">
                      <RichText text={section.body} />
                    </p>
                  ) : null}
                </div>
                <PricingTiers strings={strings} descriptions={descriptions} />
              </section>
            ) : (
              <SectionBlock key={section.id} section={section} />
            ),
          )}
        </div>

        <div className="wrap">
          <Faq content={content} />
        </div>

        {hasClosing ? null : (
          <div className="wrap closing">
            <div className="closing-inner">
              <h2>{strings.closingHeading}</h2>
              <a className="backtotool" href="/#tool">
                {strings.ctaSlowSong}
              </a>
            </div>
          </div>
        )}
      </main>
      <SiteFooter config={config} language={language} />
    </>
  );
}

export default PricingPage;
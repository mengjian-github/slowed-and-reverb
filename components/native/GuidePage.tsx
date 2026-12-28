import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import { formatUpdated } from "@/lib/format-updated";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, SectionBody, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";
import { WorkedExample } from "./WorkedExample";

/**
 * The how-to guide, tool first: the home page's own tool sits directly under
 * the H1 with one short hint, the sections teach the method (the worked
 * example section embeds the editable calculator), and the closing sends the
 * reader back to the tool.
 */
export function GuidePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const exampleIndex = content.sections.findIndex((section) => section.id === "worked-example");
  const before = exampleIndex === -1 ? content.sections : content.sections.slice(0, exampleIndex);
  const example =
    exampleIndex === -1 ? null : (content.sections[exampleIndex] as (typeof content.sections)[number]);
  const after = exampleIndex === -1 ? [] : content.sections.slice(exampleIndex + 1);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/how-to-make-slowed-and-reverb/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <p className="hero-lede">
              <Rich text={content.heroText} />
            </p>
            {content.updated ? (
              <p className="page-updated">
                Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
              </p>
            ) : null}
          </div>
        </section>
        <div className="tool-anchor">
          <SlowTool strings={strings} capability="slowed-reverb-engine" />
        </div>
        <Sections sections={before} />
        {example ? (
          <section className="section" id={example.id}>
            <h2>{example.title}</h2>
            <SectionBody section={example} />
            <WorkedExample />
          </section>
        ) : null}
        <Sections sections={after} />
        <Faq entries={content.faq} />
        <Closing
          id="closing"
          title="Make one now"
          body="The tool above is already set to the slowed + reverb preset: pick a song and press the render button."
          actionLabel={primaryCta?.label ?? "Open the tool"}
          actionHref={primaryCta?.href ?? "/"}
        />
        <section className="section" id="related">
          <div className="body">
            <p>
              Related page: the{" "}
              <a href="/slowed-and-reverb-studio/">slowed and reverb studio</a>.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

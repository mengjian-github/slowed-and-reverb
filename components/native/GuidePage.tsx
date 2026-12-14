import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import { formatUpdated } from "@/lib/format-updated";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";

/**
 * The how-to guide: the same chrome, sections and closing as every content
 * page, rendering the words content/how-to-make-slowed-and-reverb.json
 * carries. No tool, no new look — this page only teaches the method the
 * site's one tool performs, and sends the reader to it.
 */
export function GuidePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];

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
        <Sections sections={content.sections} />
        <Faq entries={content.faq} />
        <Closing
          title="Make one now"
          body="The panel is on the home page: pick a song and the values above are already set."
          actionLabel={primaryCta?.label ?? "Open the tool"}
          actionHref={primaryCta?.href ?? "/"}
        />
        <section className="section" id="related">
          <div className="body">
            <p>
              When a fixed preset is not enough, the{" "}
              <a href="/slowed-and-reverb-studio/">slowed and reverb studio</a>{" "}
              opens the same panel with the speed, pitch, reverb and width
              axes all left open for fine tuning.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

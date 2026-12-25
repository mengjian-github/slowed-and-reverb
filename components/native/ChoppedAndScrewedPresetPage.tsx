import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import { formatUpdated } from "@/lib/format-updated";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The chopped-and-screwed preset: the site's own tool panel opened on its
 * 0.75× / −4 st / 45% preset, with the words content/
 * chopped-and-screwed-preset.json carries around it. Same chrome, type and
 * section kit as /daycore-maker/ — content, not a new look or tool.
 */
export function ChoppedAndScrewedPresetPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/chopped-and-screwed-preset/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            {content.updated ? (
              <p className="page-updated">
                Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
              </p>
            ) : null}
            <p className="hero-lede">
              <Rich text={content.heroText} />
            </p>
          </div>
        </section>
        <section className="tool">
          <div className="tool-inner">
            <SlowTool strings={strings} capability="preset-and-guide-loader" initialPreset="chopped" />
          </div>
        </section>
        <Sections sections={content.sections} />
        <Faq entries={content.faq} />
        <Closing
          title="Make one now"
          body="The panel is at the top of this page: pick a song and the preset is already set."
          actionLabel={primaryCta?.label ?? "Back to the tool"}
          actionHref={primaryCta?.href ?? "/chopped-and-screwed-preset/"}
        />
        <section className="section" id="related">
          <div className="body">
            <p>
              Related pages: the{" "}
              <a href="/daycore-maker/">daycore maker</a> for the neighbouring slow style, and the{" "}
              <a href="/how-to-make-slowed-and-reverb/">how to make slowed and reverb</a> guide for the
              whole method.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

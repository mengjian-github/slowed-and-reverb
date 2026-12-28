import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The studio page: the site's one panel opened on its default slowed preset,
 * with the fine-control copy from content/slowed-and-reverb-studio.json. The
 * same chrome, sections and type as the rest of the site — this is a content
 * landing variant, not a new look or a new tool.
 */
export function StudioPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/slowed-and-reverb-studio/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="slowed-reverb-engine" />
            {content.updated ? (
              <p className="page-updated hero-updated">
                Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
              </p>
            ) : null}
            {content.heroText ? (
              <p className="hero-rest">
                <Rich text={content.heroText} />
              </p>
            ) : null}
          </div>
        </section>
        <Sections sections={content.sections} />
        <section className="section" id="related">
          <h2>Next on this site</h2>
          <div className="body">
            <p>
              The single directions have their own pages: the{" "}
              <a href="/daycore-maker/">daycore maker</a> and the{" "}
              <a href="/nightcore-maker/">nightcore maker</a> each open this
              same panel on one corner of the controls, and{" "}
              <a href="/how-to-make-slowed-and-reverb/">how to make slowed
              and reverb</a> walks through the classic slowed combination
              step by step.
            </p>
          </div>
        </section>
        <Faq entries={content.faq} />
        <Closing
          title="Tune the next song here"
          body="The panel on this page does the whole job: pick a file from your device, move the four axes until it matches the edit in your head, then export the WAV."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

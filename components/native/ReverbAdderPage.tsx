import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The reverb-adder variant of the site's one tool: the same panel, the same
 * sections and the same chrome as the rest of the site, with the words the
 * copy in content/reverb-adder.json carries. The panel opens on the tool's
 * own "space" preset — speed 1x, pitch 0, with the speed and pitch controls
 * pinned — which is the sound this page's copy describes.
 */
export function ReverbAdderPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/reverb-adder/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="preset-and-guide-loader" initialPreset="space" />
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
              When a speed change is the point instead, the{" "}
              <a href="/daycore-maker/">daycore maker</a> slows the same song
              down with a heavy reverb and the{" "}
              <a href="/nightcore-maker/">nightcore maker</a> speeds it up,
              each in the same panel this one uses — while{" "}
              <a href="/how-to-make-slowed-and-reverb/">how to make slowed
              and reverb</a> walks through the classic slowed combination step
              by step, and the{" "}
              <a href="/slowed-and-reverb-studio/">slowed and reverb studio</a>{" "}
              gives that same panel every axis at once for fine tuning.
            </p>
          </div>
        </section>
        <Faq entries={content.faq} />
        <Closing
          id="back-to-the-tool"
          title="Add the space now"
          body="The panel on this page does the whole job: pick a file from your device and it loads already set to speed 1× and pitch 0, so only the reverb moves."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

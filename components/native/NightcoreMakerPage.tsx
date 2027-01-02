import "./NightcoreGuide.css";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The nightcore variant of the site's one tool: the same panel, the same
 * sections and the same chrome as the rest of the site, with the words the
 * copy in content/nightcore-maker.json carries. The panel opens on the tool's
 * own nightcore preset — speed 1x, pitch +5 st — which is the sound this
 * page's copy describes.
 */
export function NightcoreMakerPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/nightcore-maker/" />
      <main id="main" className="site-main nightcore-guide">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="preset-and-guide-loader" initialPreset="nightcore" />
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
              The opposite direction has its own page: the{" "}
              <a href="/daycore-maker/">daycore maker</a> slows the same song
              down with a heavy reverb, and{" "}
              <a href="/how-to-make-slowed-and-reverb/">how to make slowed
              and reverb</a> walks through the plain slowdown step by step.
              All three run in the same panel this one uses, which the{" "}
              <a href="/slowed-and-reverb-studio/">slow and reverb studio</a>{" "}
              opens without any preset decided for you.
            </p>
          </div>
        </section>
        <section className="section">
          <h2>Nightcore maker questions</h2>
          <div className="body">
            <p>
              These answers cover practical details that come up once you
              start experimenting with tracks of your own.
            </p>
          </div>
        </section>
        <Faq entries={content.faq} />
        <Closing
          title="Pitch up the next song"
          body="The panel on this page does the whole job: pick a file from your device and the nightcore preset, with its +5 st lift, is already on."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

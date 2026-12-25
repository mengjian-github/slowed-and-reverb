import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections, type SectionArt } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The daycore variant of the site's one tool: the same panel, the same sections
 * and the same chrome as the rest of the site, with the words the copy in
 * content/daycore-maker.json carries. The panel opens on the tool's own daycore
 * preset — 0.7x, −3 semitones, 35% reverb — which is the start copy describes.
 */
const ART: Record<string, SectionArt> = {
  "what-daycore-is": {
    src: "/images/cassette-j-card.png",
    alt: "A cassette J-card with a hand-written track list, lying beside the tape it belongs to.",
    caption:
      "The sound this tool copies came from tapes played back slowly, with the tape's own tail behind every hit.",
    layout: "split",
  },
};

export function DaycoreMakerPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/daycore-maker/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="preset-and-guide-loader" initialPreset="daycore" />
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
        <Sections sections={content.sections.filter((s) => s.id !== "faq-numbers")} art={ART} />
        <section className="section" id="related">
          <h2>Next on this site</h2>
          <div className="body">
            <p>
              The plain slowdown has its own page and guide: the{" "}
              <a href="/">slowed-and-reverb maker</a> on the homepage, and{" "}
              <a href="/how-to-make-slowed-and-reverb/">how to make slowed
              and reverb</a> for the walkthrough. They run in the same panel
              this one uses, and the{" "}
              <a href="/slowed-and-reverb-studio/">slow and reverb studio</a>{" "}
              opens that panel with all four axes left open for fine tuning.
            </p>
          </div>
        </section>
        <Sections sections={content.sections.filter((s) => s.id === "faq-numbers")} art={ART} />
        <Faq entries={content.faq} />
        <Closing
          title="Slow the next song"
          body="The panel on this page does the whole job: pick a file from your device and the daycore preset, with its reverb, is already on."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
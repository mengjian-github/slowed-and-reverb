import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections, type SectionArt } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The daycore variant of the site's one tool: the same panel, the same sections
 * and the same chrome as the rest of the site, with the words the copy in
 * content/daycore-maker.json carries. The panel opens on the tool's own slowed
 * preset, which is the 0.85x, heavy-reverb start that copy describes.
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

/** The panel owns the first screen: the page's explanation follows the tool. */
export function DaycoreMakerPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/daycore-maker/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} />
            <p className="hero-lede hero-rest">
              <Rich text={content.heroText} />
            </p>
          </div>
        </section>
        <Sections sections={content.sections} art={ART} />
        <Faq entries={content.faq} />
        <Closing
          title="Slow the next song"
          body="The panel on this page does the whole job: pick a file from your device and the slowed preset, with its reverb, is already on."
          actionLabel={strings.startNotReady}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
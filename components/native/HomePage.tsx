import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Faq, Closing, type SectionArt } from "./Sections";
import { HomeSections } from "./HomeSections";
import { SlowTool } from "./SlowTool";
import { formatUpdated } from "@/lib/format-updated";

// Each picture is tied to the section it is evidence for: the earbuds the song
// plays through on the way home is the design's own picture for this site, and
// the one picture the plan names on this page (reverb-and-listening). Sections
// the plan draws without a picture carry none.
const ART: Record<string, SectionArt> = {
  "reverb-and-listening": {
    src: "/images/earbuds-on-the-commute.png",
    alt: "Wired earbuds resting on a train seat beside a phone showing a track playing.",
    caption: "A whole song takes a minute on a laptop and longer on a phone; the WAV it writes plays anywhere.",
    layout: "split",
  },
};

export function HomePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="slowed-reverb-engine" />
            {content.heroText ? (
              <p className="hero-rest">
                <Rich text={content.heroText} />
              </p>
            ) : null}
          </div>
        </section>

        <HomeSections sections={content.sections} art={ART} />
        <Faq entries={content.faq} />
        <Closing
          title="Slow the next song"
          body="Pick a song from your device and press Slow it down. The render happens in this tab, and the WAV lands in your downloads."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
        {content.updated ? (
          <p className="page-updated">
            Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
          </p>
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
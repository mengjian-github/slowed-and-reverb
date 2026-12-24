import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Faq, Closing, type SectionArt } from "./Sections";
import { HomeSections } from "./HomeSections";
import { SlowTool } from "./SlowTool";
import { formatUpdated } from "@/lib/format-updated";

// Each picture is tied to the section it is evidence for: the room the song is
// played in, the cassette the sound is named after, the phone that filmed it,
// the earbuds it plays through on the way home.
const ART: Record<string, SectionArt> = {
  "what-slowed-and-reverb-means": {
    src: "/images/cassette-j-card.png",
    alt: "A cassette J-card printed with a hand-written track list, lying next to the tape it belongs to.",
    caption: "The sound this tool copies came from tapes played back slowly, with the tape's own tail behind every hit.",
    layout: "split",
  },
  "four-versions": {
    src: "/images/phone-filming-at-night.png",
    alt: "A phone propped up in a dark room, filming a speaker while a song plays.",
    caption: "Most versions of these songs reach people as phone footage, sped up or slowed down before they are uploaded.",
    layout: "band",
  },
  "formats-and-limits": {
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
            <SlowTool strings={strings} />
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
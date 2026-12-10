import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections, type SectionArt } from "./Sections";
import { SlowTool } from "./SlowTool";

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
            {/* The explanation sits under the panel: the first screen belongs
                to the tool, so nothing stands between the title and the file
                picker (the page's whole explanation follows the tool). */}
            <SlowTool strings={strings} />
            <p className="hero-lede hero-rest">
              <Rich text={content.heroText} />
            </p>
          </div>
          <div className="hero-photo-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="hero-photo"
              src="/images/room-at-night.png"
              alt="A dark room at night with a speaker on a desk, its grille lit by one lamp."
            />
          </div>
        </section>

        <Sections sections={content.sections} art={ART} />
        <Faq entries={content.faq} />
        <Closing
          title="Slow the next song"
          body="Pick a song from your device and press Slow it down. The render happens in this tab, and the WAV lands in your downloads."
          actionLabel={strings.slowASong}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
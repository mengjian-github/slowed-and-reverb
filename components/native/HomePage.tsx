import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import SlowedReverbTool from "./SlowedReverbTool";
import { PageSections } from "./PageSections";
import { RichText } from "./RichText";

// The home page: the comp's first screen — headline, one sentence, and the
// console the visitor works in, on the oil-teal field — then the band of the
// room the sound is made in, then the questions the tool leaves open.
export function HomePage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const language = config.language ?? "en";

  return (
    <>
      <SiteHeader config={config} language={language} currentPath={route.path} />
      <main>
        <section className="hero" id="console-bay">
          <div className="wrap">
            <h1>{content.h1}</h1>
            <p className="lede">
              <RichText text={content.heroText} />
            </p>
            <SlowedReverbTool strings={strings} />
          </div>
        </section>

        <div className="band">
          <img
            src="/images/room-at-night.png"
            alt="A dim room at night lit by one warm lamp, headphones and a phone on the desk beside a closed laptop"
            width={1440}
            height={420}
          />
        </div>

        <div className="wrap page-sections">
          <PageSections content={content} />
          <p className="backtotool">
            <a className="link-quiet" href="#console-bay">{strings.backToTool}</a>
          </p>
        </div>
      </main>
      <SiteFooter config={config} language={language} />
    </>
  );
}

export default HomePage;
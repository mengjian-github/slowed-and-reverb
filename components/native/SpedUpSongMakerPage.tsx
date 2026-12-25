import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Closing, Faq, Sections } from "./Sections";
import { SlowTool } from "./SlowTool";

/**
 * The sped-up variant of the site's one tool: the same panel, sections and
 * chrome as the other maker pages, opening at 1.15x with pitch at 0 st.
 */
export function SpedUpSongMakerPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/sped-up-song-maker/" />
      <main id="main" className="site-main">
        <section className="hero">
          <div className="hero-inner">
            <h1>{content.h1}</h1>
            <SlowTool strings={strings} capability="preset-and-guide-loader" initialPreset="sped" />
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
        <Faq entries={content.faq} />
        <Closing
          title="Speed up the next song"
          body="The panel on this page does the whole job: pick a file from your device and the sped up preset is already on, with pitch at 0 st."
          actionLabel={primaryCta?.label ?? "Speed up a song"}
          actionHref="#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}

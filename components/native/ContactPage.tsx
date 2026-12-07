import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { ContactForm } from "./ContactForm";
import { Faq, SectionBlock } from "./PageSections";
import { RichText } from "./RichText";

// The contact page: the way to reach the site is the form, first, beside the
// one thing a useful message must carry. The rest of the page answers what
// happens after the send.
export function ContactPage({ route, content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const language = config.language ?? "en";
  const sections = content.sections ?? [];
  const [first, ...rest] = sections;
  const hasClosing = sections.some((section) => section.id === "closing");

  return (
    <>
      <SiteHeader config={config} language={language} currentPath={route.path} />
      <main>
        <div className="wrap page-head">
          <h1>{content.h1}</h1>
          <p className="lede">
            <RichText text={content.heroText} />
          </p>
        </div>

        <div className="wrap contact-grid">
          <ContactForm strings={strings} />
          {first ? (
            <div className="contact-aside">
              <SectionBlock section={first} />
            </div>
          ) : null}
        </div>

        <div className="wrap page-sections">
          {rest.map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}
        </div>

        <div className="wrap">
          <Faq content={content} />
        </div>

        {hasClosing ? null : (
          <div className="wrap closing">
            <div className="closing-inner">
              <h2>{strings.closingHeading}</h2>
              <a className="backtotool" href="/#tool">
                {strings.ctaSlowSong}
              </a>
            </div>
          </div>
        )}
      </main>
      <SiteFooter config={config} language={language} />
    </>
  );
}

export default ContactPage;
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { ContactForm } from "./ContactForm";
import { Closing, Faq, Sections } from "./Sections";

export function ContactPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/contact/" />
      <main id="main" className="site-main">
        <div className="doc-head">
          <h1>{content.h1}</h1>
          <p className="doc-lede">
            <Rich text={content.heroText} />
          </p>
        </div>

        <p className="page-updated">
          Last updated {content.updated ? <time dateTime={content.updated}>{formatUpdated(content.updated)}</time> : null}
        </p>

        <div className="contact-grid">
          <div className="contact-form-col">
            <h2 className="contact-heading">{strings.contactMessageLabel}</h2>
            <ContactForm strings={strings} page="/contact/" />
          </div>
          <aside className="contact-aside" aria-label="What happens next">
            <h2>What happens next</h2>
            <ol className="steps">
              <li>Your message lands in this site&apos;s own inbox on the server, not on a mailing list.</li>
              <li>A person reads it, usually the same day, and answers the address you leave.</li>
              <li>For an export that came out wrong or a plan you need changed, say which song and which settings.</li>
            </ol>
            <p className="contact-note">
              Your audio never arrives here: the tool runs in your tab and nothing is uploaded.
            </p>
          </aside>
        </div>

        <Sections sections={content.sections} />
        <Faq entries={content.faq} />
        <Closing
          title="Back to the song"
          body="The tool is on the home page, and the free plan exports a WAV without an account."
          actionLabel={strings.slowASong}
          actionHref="/#tool"
        />
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { Faq, SectionBody } from "./Sections";
import AccountPanel from "./AccountPanel";

export function AccountPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath="/account/" />
      <main id="main" className="site-main">
        <div className="doc-head">
          <h1>{content.h1}</h1>
          <p className="doc-lede">
            <Rich text={content.heroText} />
          </p>
        </div>

        <div className="section account-wrap">
          <AccountPanel />
        </div>

        {content.sections.map((section) => (
          <section className="section account-facts" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            <SectionBody section={section} />
          </section>
        ))}

        {content.faq?.length ? <Faq entries={content.faq} /> : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
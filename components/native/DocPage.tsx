import type { ReactNode } from "react";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { Faq, SectionBlock } from "./PageSections";
import { RichText } from "./RichText";

// A document page: the policy the visitor came to read, held in a measure that
// is comfortable to read, with its own index beside it so a clause can be found
// without scrolling the whole thing. Each legal page passes the one panel its
// subject needs above the text (a diagram, an ask, nothing).
type Props = NativeRouteProps & { figure?: ReactNode };

export function DocPage({ route, content, config, figure }: Props) {
  const strings = uiStringsFor(config.language);
  const language = config.language ?? "en";
  const sections = content.sections ?? [];
  const hasClosing = sections.some((section) => section.id === "closing");

  return (
    <>
      <SiteHeader config={config} language={language} currentPath={route.path} />
      <main>
        <div className="wrap page-head doc-head">
          <h1>{content.h1}</h1>
          <p className="lede">
            <RichText text={content.heroText} />
          </p>
          {figure}
        </div>

        <div className="wrap legal">
          <nav className="legal-toc" aria-label={strings.docIndex}>
            <h2>{strings.docIndex}</h2>
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>

          <div className="legal-body">
            {sections.map((section) => (
              <SectionBlock key={section.id} section={section} />
            ))}
          </div>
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

export default DocPage;
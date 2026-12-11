import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Rich } from "@/components/site/Rich";
import { formatUpdated } from "@/lib/format-updated";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { SectionBody } from "./Sections";

export type DocCallout = {
  title: string;
  body: string;
  label: string;
  href: string;
};

/** The shell the four legal pages share: one reading column, one index. */
export function DocPage({
  content,
  config,
  currentPath,
  callout,
}: NativeRouteProps & { currentPath: string; callout: DocCallout }) {
  const strings = uiStringsFor(config.language);

  return (
    <>
      <SiteHeader config={config} strings={strings} currentPath={currentPath} />
      <main id="main" className="site-main">
        <div className="doc-head">
          <h1>{content.h1}</h1>
          <p className="doc-lede">
            <Rich text={content.heroText} />
          </p>
          {content.updated ? (
            <p className="page-updated">
              Last updated <time dateTime={content.updated}>{formatUpdated(content.updated)}</time>
            </p>
          ) : null}
        </div>

        <div className="doc-grid">
          <nav className="doc-index" aria-label={strings.onThisPage}>
            <p>{strings.onThisPage}</p>
            <ol>
              {content.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="prose">
            {content.sections.map((section) => (
              <section id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                <SectionBody section={section} />
              </section>
            ))}
          </article>
        </div>

        <aside className="doc-callout">
          <h2>{callout.title}</h2>
          <p>{callout.body}</p>
          <a className="doc-callout-action" data-doc-callout-action="" href={callout.href}>
            {callout.label}
          </a>
        </aside>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
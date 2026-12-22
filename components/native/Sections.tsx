import { Rich } from "@/components/site/Rich";
import type { PageContent } from "@/lib/content";

type Section = PageContent["sections"][number];
type Item = { title?: string; body?: string };
type Step = string | { title?: string; body?: string };

export type SectionArt = { src: string; alt: string; caption?: string; layout: "split" | "band" };

function Art({ art }: { art: SectionArt }) {
  return (
    <figure className="figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art.src} alt={art.alt} loading="lazy" decoding="async" />
      {art.caption ? <figcaption>{art.caption}</figcaption> : null}
    </figure>
  );
}

export function SectionBody({ section }: { section: Section }) {
  const items = (section.items ?? []) as Item[];
  const steps = (section.steps ?? []) as Step[];
  return (
    <>
      {section.body ? (
        <div className="body">
          {/* Blank lines in body split it into paragraphs: a 200-word block
              stays one unbroken <p>, which reads as a wall (post-launch). */}
          {section.body.split(/\n{2,}/).map((paragraph, paragraphIndex) => (
            <p key={paragraphIndex}>
              {paragraph.split(/\*\*([^*\r\n]+)\*\*/g).map((part, index) =>
                index % 2 ? <strong key={index}><Rich text={part} /></strong> : <Rich key={index} text={part} />
              )}
            </p>
          ))}
        </div>
      ) : null}
      {section.table ? (
        <div className="ss-scroll">
          <table className="data-table">
            {section.table.caption ? <caption>{section.table.caption}</caption> : null}
            <thead>
              <tr>
                {section.table.columns.map((column) => (
                  <th key={column} scope="col">{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, index) => (
                <tr key={index}>
                  {row.cells.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      <Rich text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {items.length ? (
        <ul className="item-list">
          {items.map((item, index) => (
            <li key={index}>
              {item.title ? (<><strong>{item.title}</strong>{" "}</>) : null}
              {item.body ? (
                <span>
                  <Rich text={item.body} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {steps.length ? (
        <ol className="steps">
          {steps.map((step, index) => (
            <li key={index} id={((section.stepIds ?? []) as string[])[index]}>
              {typeof step === "string" ? (
                step
              ) : (
                <>
                  {step.title ? <strong>{step.title}</strong> : null}{" "}
                  {step.body ? <Rich text={step.body} /> : null}
                </>
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

/**
 * Sections render in the order content.<page>.sections stores, so the owner can
 * reorder them from the Studio. A section with artwork becomes the page's
 * stopping place: a two-column spread, or a full-bleed band.
 */
export function Sections({
  sections,
  art = {},
}: {
  sections: PageContent["sections"];
  art?: Record<string, SectionArt>;
}) {
  return (
    <>
      {sections.map((section) => {
        const picture = art[section.id];
        const anchors = (section.anchors ?? []).map((a) => (
          <span key={a} id={a} className="anchor" aria-hidden="true" />
        ));
        if (picture && picture.layout === "band") {
          return (
            <section className="band" id={section.id} key={section.id}>
              <div className="band-inner">{anchors}
                <div className="band-copy">
                  <h2>{section.title}</h2>
                  <SectionBody section={section} />
                </div>
                <Art art={picture} />
              </div>
            </section>
          );
        }
        if (picture) {
          return (
            <section className="section split" id={section.id} key={section.id}>
              {anchors}
              <div className="split-copy">
                <h2>{section.title}</h2>
                <SectionBody section={section} />
              </div>
              <Art art={picture} />
            </section>
          );
        }
        return (
          <section className="section" id={section.id} key={section.id}>
            {anchors}
            <h2>{section.title}</h2>
            <SectionBody section={section} />
          </section>
        );
      })}
    </>
  );
}

export function Faq({ entries }: { entries: PageContent["faq"] }) {
  if (!entries?.length) return null;
  return (
    <section className="section" id="faq">
      <h2>Questions</h2>
      <div className="faq">
        {entries.map((entry) => (
          <details key={entry.question}>
            <summary>{entry.question}</summary>
            <p>
              <Rich text={entry.answer} />
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing({
  title,
  body,
  actionLabel,
  actionHref,
  id,
}: {
  title: string;
  body?: string;
  actionLabel: string;
  actionHref: string;
  /** Optional jump target so a TOC can point at the closing call to action. */
  id?: string;
}) {
  return (
    <section className="closing" id={id}>
      <h2>{title}</h2>
      {body ? <p>{body}</p> : null}
      <a className="btn btn-primary" href={actionHref}>
        {actionLabel}
      </a>
    </section>
  );
}
import { Rich } from "@/components/site/Rich";
import { Section } from "@/components/Layout";
import type { PageContent } from "@/lib/content";
import { Sections, type SectionArt } from "./Sections";

type Section = PageContent["sections"][number];
type Item = { title?: string; body?: string };
type Step = string | { title?: string; body?: string };

/** The copy a reading section already owns, rendered exactly as `Sections` renders it. */
function Copy({ section }: { section: Section }) {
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
 * A reading section of the home page composed from the layout kit's `Section`
 * with an `aside`: the kit's `aside` puts the section's own table or steps
 * beside its prose, so no screen is half empty (post-launch desktop-column).
 * Every word, anchor and table cell comes from `content.home.json`; nothing is
 * shortened, merged or reworded.
 */
function ReadingAside({ section }: { section: Section }) {
  const items = (section.items ?? []) as Item[];
  const steps = (section.steps ?? []) as Step[];
  const parts: { id?: string; title?: string; text?: string }[] = [];
  // The section's own table becomes the aside: its first column (the "what it
  // means" column) heads each row, the rest of the row is what it says.
  if (section.table) {
    parts.push(
      ...section.table.rows.map((row) => ({
        title: row.cells[0],
        text: row.cells.slice(1).join(" — "),
      }))
    );
  }
  parts.push(
    ...items.filter((item) => item.title && item.body).map((item) => ({ title: item.title, text: item.body }))
  );
  // Steps keep their own id so the anchor to #settings-two-speeds still lands.
  parts.push(
    ...steps
      .map((step, index) => ({
        id: ((section.stepIds ?? []) as string[])[index],
        title: typeof step === "string" ? undefined : step.title,
        text: typeof step === "string" ? step : step.body,
      }))
      .filter((part) => part.title || part.text)
  );
  if (!parts.length) return null;
  return (
    <ul className="ss-set">
      {parts.map((part, index) => (
        <li key={index} id={part.id}>
          {part.title ? (
            <>
              <h4>{part.title}</h4>
              {part.text ? <p><Rich text={part.text} /></p> : null}
            </>
          ) : part.text ? (
            <p><Rich text={part.text} /></p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The three reading sections the post-launch finding names; the rest of the page keeps rendering through `Sections`. */
const READING = new Set(["slow-and-reverb-spelling", "names-one-tool", "first-version-in-30-seconds"]);

export function HomeSections({
  sections,
  art = {},
}: {
  sections: PageContent["sections"];
  art?: Record<string, SectionArt>;
}) {
  return (
    <>
      {sections.map((section) =>
        READING.has(section.id) ? (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            lead={section.body ? section.body.split(/\n{2,}/)[0] : undefined}
            aside={<ReadingAside section={section} />}
          >
            <Copy section={section} />
          </Section>
        ) : (
          <SectionsBlock key={section.id} section={section} art={art} />
        )
      )}
    </>
  );
}

/** One non-reading section, delegated to the existing `Sections` renderer so bands and artwork stay untouched. */
function SectionsBlock({
  section,
  art,
}: {
  section: PageContent["sections"][number];
  art: Record<string, SectionArt>;
}) {
  return <Sections sections={[section]} art={art} />;
}

import type { PageContent } from "@/lib/content";
import { RichText } from "./RichText";

// Sections are rendered in the order content.<page>.sections holds them: the
// owner reorders the page from the Studio without touching this file.
type Section = PageContent["sections"][number];

function itemText(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") {
    const o = item as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title : typeof o.label === "string" ? o.label : "";
    const body = typeof o.body === "string" ? o.body : typeof o.description === "string" ? o.description : "";
    const value = typeof o.value === "string" ? o.value : "";
    return [title, value, body].filter(Boolean).join(" — ");
  }
  return "";
}

function Table({ table }: { table: NonNullable<Section["table"]> }) {
  const t = table as unknown as {
    caption?: string;
    headers?: string[];
    columns?: string[];
    rows?: ((string | number)[] | { cells: (string | number)[] } | Record<string, string>)[];
  };
  const headers = t.headers ?? t.columns ?? [];
  const rows = t.rows ?? [];
  // The content files write rows as { cells: [...] } (lib/content PageTable);
  // reading them as header-keyed records left every cell empty.
  const cellsOf = (row: (typeof rows)[number]): (string | number)[] => {
    if (Array.isArray(row)) return row;
    if (row && typeof row === "object" && Array.isArray((row as { cells?: unknown }).cells)) {
      return (row as { cells: (string | number)[] }).cells;
    }
    return headers.map((h) => String((row as Record<string, string>)[h] ?? ""));
  };
  return (
    <div className="tablewrap">
      <table>
        {t.caption ? <caption>{t.caption}</caption> : null}
        {headers.length > 0 && (
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri}>
              {cellsOf(row).map((cell, ci) => (
                <td key={ci} data-label={headers[ci] ?? ""}>
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionBlock({ section }: { section: Section }) {
  const s = section as Section & { table?: Section["table"] };
  return (
    <section className="sec" id={s.id} aria-labelledby={`${s.id}-h`}>
      <div className="sec-body">
        <h2 id={`${s.id}-h`}>{s.title}</h2>
        {s.body ? (
          <p className="prose">
            <RichText text={s.body} />
          </p>
        ) : null}
        {s.items && s.items.length > 0 ? (
          <ul className="ticks">
            {s.items.map((item, i) => (
              <li key={i}>
                <RichText text={itemText(item)} />
              </li>
            ))}
          </ul>
        ) : null}
        {s.steps && s.steps.length > 0 ? (
          <ol className="steps">
            {s.steps.map((step, i) => (
              <li key={i}>
                <RichText text={typeof step === "string" ? step : itemText(step)} />
              </li>
            ))}
          </ol>
        ) : null}
        {s.table ? <Table table={s.table} /> : null}
      </div>
    </section>
  );
}

export function PageSections({ content }: { content: PageContent }) {
  return (
    <div className="sections">
      {(content.sections ?? []).map((section) => (
        <SectionBlock key={section.id} section={section} />
      ))}
    </div>
  );
}

export function Faq({ content }: { content: PageContent }) {
  const faq = content.faq ?? [];
  if (faq.length === 0) return null;
  return (
    <section className="sec faq" id="faq" aria-labelledby="faq-h">
      <div className="sec-body">
        <h2 id="faq-h">Questions</h2>
        <div className="faq-list">
          {faq.map((q, i) => (
            <details key={i} className="faq-item">
              <summary>{q.question}</summary>
              <p className="prose">
                <RichText text={q.answer} />
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
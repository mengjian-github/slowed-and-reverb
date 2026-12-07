import type { ReactNode } from "react";

// Approved copy is written in a light markdown: **bold**, [text](/href/) and
// `code`. It is rendered as elements here so a link in a sentence stays a link.
const TOKEN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`)/g;

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  for (const part of text.split(TOKEN)) {
    if (!part) continue;
    const key = `${keyPrefix}-${i++}`;
    if (part.startsWith("**") && part.endsWith("**")) {
      out.push(<strong key={key}>{part.slice(2, -2)}</strong>);
    } else if (part.startsWith("`") && part.endsWith("`")) {
      out.push(<code key={key}>{part.slice(1, -1)}</code>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (link) {
        out.push(
          <a key={key} href={link[2]}>
            {link[1]}
          </a>,
        );
      } else {
        out.push(part);
      }
    }
  }
  return out;
}

export function RichText({ text }: { text: string }) {
  return <>{inline(text, "rt")}</>;
}
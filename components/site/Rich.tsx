/**
 * Approved copy carries inline links written as [words](/path/). This turns
 * them into real anchors; everything else stays text.
 */
import type { ReactNode } from "react";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function Rich({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  LINK.lastIndex = 0;
  while ((match = LINK.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const label = match[1];
    const href = match[2];
    parts.push(
      href.startsWith("/") ? (
        <a key={`l${key++}`} href={href}>
          {label}
        </a>
      ) : (
        <a key={`l${key++}`} href={href} rel="noreferrer noopener" target="_blank">
          {label}
        </a>
      ),
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
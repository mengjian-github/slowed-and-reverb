import { Sections, type SectionArt } from "./Sections";
import type { PageContent } from "@/lib/content";

/**
 * Every section of the home page renders through the same `Sections` renderer:
 * the three reading sections the earlier desktop-column finding composed as a
 * kit `Section` with an `aside` left the page with a second left edge (x=120
 * beside the page's x=180), zero room between their paragraphs (the kit zeroes
 * sibling padding, while the page's `.section` rhythm uses `--gap`) and a
 * packed 0px `ss-set` aside beside a half-empty column (post-launch,
 * 2026-12-18). Rendering them like every other block puts their table, item
 * list and steps back in the page's own flow — one measure, one rhythm, no
 * empty column — with every word, anchor and table cell kept from
 * `content/home.json`.
 */
export function HomeSections({
  sections,
  art = {},
}: {
  sections: PageContent["sections"];
  art?: Record<string, SectionArt>;
}) {
  return <Sections sections={sections} art={art} />;
}

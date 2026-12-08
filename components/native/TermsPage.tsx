import type { NativeRouteProps } from "./registry";
import { DocPage } from "./DocPage";

export function TermsPage(props: NativeRouteProps) {
  return (
    <DocPage
      {...props}
      currentPath="/terms/"
      callout={{
        title: "What you may do with an export",
        body: "The tool is yours to use on recordings you have the right to change. An export of someone else's song is a derivative work, and what you may publish depends on that recording, not on your plan.",
        label: "Slow a song you own",
        href: "/#tool",
      }}
    />
  );
}
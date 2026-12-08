import type { NativeRouteProps } from "./registry";
import { DocPage } from "./DocPage";

export function CookiesPage(props: NativeRouteProps) {
  return (
    <DocPage
      {...props}
      currentPath="/cookies/"
      callout={{
        title: "A tool that needs no cookie banner",
        body: "The export count is the only thing this site keeps in your browser, and it stays on your device. Clearing site data resets it, and the tool keeps working.",
        label: "Slow a song free",
        href: "/#tool",
      }}
    />
  );
}
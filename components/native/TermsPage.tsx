import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { DocPage } from "./DocPage";

// Terms: a document read clause by clause. No panel above it — the index beside
// the text is the only tool the visitor needs here.
export function TermsPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}

export default TermsPage;
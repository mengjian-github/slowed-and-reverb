import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { DocPage } from "./DocPage";

// Refunds: the visitor most often arrives angry about a charge, so the ask sits
// at the top of the page, before the clauses that explain it.
export function RefundsPage(props: NativeRouteProps) {
  const strings = uiStringsFor(props.config.language);
  return (
    <DocPage
      {...props}
      figure={
        <div className="doc-callout">
          <div>
            <p className="doc-callout-title">{strings.refundCta}</p>
            <p className="doc-callout-line">{strings.refundCtaLine}</p>
          </div>
          <a className="doc-callout-action" href="/contact/">
            {strings.refundCta}
          </a>
        </div>
      }
    />
  );
}

export default RefundsPage;
import type { NativeRouteProps } from "./registry";
import { DocPage } from "./DocPage";

export function RequestRefundPage(props: NativeRouteProps) {
  return (
    <DocPage
      {...props}
      currentPath="/refund/"
      callout={{
        title: "One message is enough",
        body: "Pick one route — the account page control or the contact form — and include the receipt email, the order reference and the charge date. Approved money goes back to the card that paid.",
        label: "Write with the contact form",
        href: "/contact/",
      }}
    />
  );
}

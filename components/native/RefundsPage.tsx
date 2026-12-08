import type { NativeRouteProps } from "./registry";
import { DocPage } from "./DocPage";

export function RefundsPage(props: NativeRouteProps) {
  return (
    <DocPage
      {...props}
      currentPath="/refunds/"
      callout={{
        title: "Ask for a refund or a cancellation",
        body: "One message with the email on your receipt is enough. Refunds go back to the card that paid within 14 days of the charge, and a cancellation stops the next renewal while the period you paid for runs to its end.",
        label: "Write to us about a refund",
        href: "/contact/",
      }}
    />
  );
}
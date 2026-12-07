import type { NativeRouteProps } from "@/components/native/registry";
import { DocPage } from "./DocPage";

// Cookies: the shortest of the documents. It is read to answer one question —
// what is stored on this device — so it is set as a document and nothing more.
export function CookiesPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}

export default CookiesPage;
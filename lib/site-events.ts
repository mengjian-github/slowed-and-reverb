"use client";

/**
 * The site's own event record (read_plan("owner-accounts.md") "Events"): one
 * helper, called at the moment a visit or a key action happens — never on page
 * load on behalf of something the visitor has not done. The Worker answers
 * POST /api/_site/events and stores the row in its D1 (binding DB).
 */

export type SiteEventName =
  | "page_view"
  | "task_start"
  | "task_complete"
  | "preview_play"
  | "export"
  | "limit_reached"
  | "checkout"
  | "purchase";

const ENDPOINT = "/api/_site/events";

/** Report one event. Measurement never breaks the tool: every failure is swallowed. */
export function reportSiteEvent(name: SiteEventName, props: Record<string, unknown> = {}): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let path = "/";
  try {
    path = new URL(document.URL).pathname || "/";
  } catch {
    path = "/";
  }
  const body = JSON.stringify({ name, path, props });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(ENDPOINT, blob)) return;
    }
  } catch {
    /* fall through to fetch */
  }
  try {
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* measurement never breaks the tool */
  }
}
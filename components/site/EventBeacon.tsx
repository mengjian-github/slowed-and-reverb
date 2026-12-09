"use client";

// The site's own client beacon: one fire-and-forget POST per event to the same-origin
// route /api/_site/event, where the Worker stores it in D1. Nothing renders on screen,
// nothing blocks a render, no external service and no package.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Module scope, so two mounts of the chrome in one document still send once. */
let lastSentPath: string | null = null;

const EVENT_PATH = "/api/_site/events";

export type EventProps = Record<string, string | number | boolean | null | undefined>;

/** The site's own public host: NEXT_PUBLIC_SITE_URL, else the page's canonical link. */
function siteHost(): string {
  const candidates: string[] = [(process.env.NEXT_PUBLIC_SITE_URL ?? "").trim()];
  if (typeof document !== "undefined") {
    candidates.push(document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "");
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return new URL(candidate, window.location.origin).hostname.toLowerCase();
    } catch {
      /* try the next candidate */
    }
  }
  return "";
}

/** Hosts that are never the site's public domain: a local dev server or a workers.dev address. */
function isPreviewHost(host: string): boolean {
  if (!host) return true;
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".workers.dev") ||
    /^[\d.]+$/.test(host)
  );
}

/** "production" only on the site's own public host; every preview address is "preview". */
export function siteEnvironment(): "production" | "preview" {
  if (typeof window === "undefined") return "preview";
  const host = window.location.hostname.toLowerCase();
  if (isPreviewHost(host)) return "preview";
  // The build is told which side of the deploy it is; a preview build is never production,
  // whatever host it ends up answering on.
  const built = (process.env.NEXT_PUBLIC_BUILD_ENV ?? "").trim().toLowerCase();
  if (built === "preview") return "preview";
  const own = siteHost();
  if (own && host === own) return "production";
  if (built === "production") return "production";
  return "preview";
}

/**
 * Send one event. Fire-and-forget: never throws, never waits, never blocks a render.
 * Keys with no real value (undefined / null) are left out of props.
 */
export function trackEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  try {
    // Microsoft Clarity: one named event per event recorded here, then the funnel step
    // its recordings are filtered on in Studio (task_start, checkout, ...). Both calls
    // are written literally so the live scripts carry them; the queue stub in
    // components/site/AnalyticsTags.tsx holds them until the tag arrives, and on a
    // preview (no tag) window.clarity is simply undefined.
    window.clarity?.("event", name);
    window.clarity?.("set", "funnel_step", name);
    const clean: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      clean[key] = value;
    }
    const path = window.location.pathname || "/";
    const body = JSON.stringify({ name, path, props: clean });
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(EVENT_PATH, blob)) return;
    }
    void fetch(EVENT_PATH, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body,
    }).catch(() => {
      /* offline or blocked: the event is simply lost */
    });
  } catch {
    /* fire and forget */
  }
}

/** Mounted once in the site chrome: one page_view for the first view of a load,
 *  entrance false for each later path change in the same tab. */
export function EventBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const path = pathname || window.location.pathname || "/";
      if (lastSentPath === path) return;
      // The tab stores nothing: this module's marker lives only in the loaded
      // document, so the first view of each page load is the entrance and a later
      // path change in the same tab is not.
      const entrance = lastSentPath === null;
      lastSentPath = path;
      trackEvent("page_view", {
        environment: siteEnvironment(),
        entrance,
        path,
        referrer: document.referrer || "",
      });
    } catch {
      /* never break the page for a beacon */
    }
  }, [pathname]);

  return null;
}
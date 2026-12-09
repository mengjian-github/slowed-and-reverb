"use client";

// The owner's measurement tags, read from lib/site-config.json (analyticsTags) and
// loaded on the production build only: a preview counts no visit. The component
// renders nothing; it appends each vendor's script to <head> once, with the vendor's
// own bootstrap written as ordinary code (never as script text).

import { useEffect } from "react";
import rawConfig from "@/lib/site-config.json";

type AnalyticsTagsConfig = {
  ga4?: string | null;
  gtm?: string | null;
  clarity?: string | null;
  cloudflare?: string | null;
  plausible?: { src?: string | null; domain?: string | null } | null;
};

type QueueFn = ((...args: unknown[]) => void) & { q?: unknown[] };

const analyticsTags = ((rawConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags ?? {}) as AnalyticsTagsConfig;

let loaded = false;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: QueueFn;
  }
}

/** The vendor's stub: it queues its calls on its own function until the tag arrives. */
function queueStub(): QueueFn {
  const fn = ((...args: unknown[]) => {
    fn.q = fn.q || [];
    fn.q.push(args);
  }) as QueueFn;
  fn.q = [];
  return fn;
}

function addScript(src: string, attrs: Record<string, string> = {}): void {
  if (!src || document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

function loadAnalyticsTags(): void {
  const { ga4, gtm, clarity, cloudflare, plausible } = analyticsTags;

  // Google Analytics 4
  if (ga4) {
    window.dataLayer = window.dataLayer || [];
    const gtag = (...args: unknown[]) => {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(args);
    };
    window.gtag = gtag;
    gtag("js", new Date());
    gtag("config", ga4);
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
  }

  // Microsoft Clarity
  if (clarity) {
    window.clarity = window.clarity || queueStub();
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
  }

  // Google Tag Manager
  if (gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
  }

  // Cloudflare Web Analytics
  if (cloudflare) {
    addScript("https://static.cloudflareinsights.com/beacon.min.js", {
      "data-cf-beacon": JSON.stringify({ token: cloudflare }),
    });
  }

  // Plausible: the script's address comes from the config, never from this file.
  if (plausible?.src) {
    addScript(plausible.src, plausible.domain ? { "data-domain": plausible.domain } : {});
  }
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (loaded) return;
    const build = (process.env.NEXT_PUBLIC_BUILD_ENV ?? "").trim().toLowerCase();
    if (build !== "production") return;
    if (typeof document === "undefined") return;
    loaded = true;
    try {
      loadAnalyticsTags();
    } catch {
      /* measurement never breaks the page */
    }
  }, []);

  return null;
}
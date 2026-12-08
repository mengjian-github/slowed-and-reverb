"use client";

// The owner's measurement tags, read from lib/site-config.json "analyticsTags"
// (Shipsite keeps that current from the owner's settings, so a later id change
// needs no code here). Rendered once by the site's layout, it draws nothing and
// loads the tags only in the production build: a preview never reports.
//
// Every vendor bootstrap is ordinary code in the effect below, never script
// text. Each tag loads only when its key is in the config.

import { useEffect } from "react";
import siteConfig from "../../lib/site-config.json";

type PlausibleTag = { src?: string; domain?: string };
type AnalyticsTagsConfig = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: PlausibleTag;
};

const tags: AnalyticsTagsConfig = ((siteConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags ?? {}) as AnalyticsTagsConfig;

const GA4_SRC = "https://www.googletagmanager.com/gtag/js?id=";
const GTM_SRC = "https://www.googletagmanager.com/gtm.js?id=";
const CLARITY_SRC = "https://www.clarity.ms/tag/";
const CLOUDFLARE_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

function appendScript(src: string, attributes: Record<string, string> = {}): void {
  const element = document.createElement("script");
  element.src = src;
  element.async = true;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.head.appendChild(element);
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const w = window as unknown as Record<string, any>;

    // Google Analytics 4
    if (tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      appendScript(`${GA4_SRC}${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity
    if (tags.clarity) {
      w.clarity =
        w.clarity ||
        function clarity() {
          (w.clarity.q = w.clarity.q || []).push(arguments);
        };
      appendScript(`${CLARITY_SRC}${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager
    if (tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`${GTM_SRC}${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics (its beacon reads data-cf-beacon)
    if (tags.cloudflare) {
      const beacon = JSON.stringify(Object.fromEntries([["token", String(tags.cloudflare)]]));
      appendScript(CLOUDFLARE_SRC, { "data-cf-beacon": beacon });
    }

    // Plausible (its script address comes from the config)
    if (tags.plausible?.src) {
      const attributes: Record<string, string> = {};
      if (tags.plausible.domain) attributes["data-domain"] = tags.plausible.domain;
      appendScript(tags.plausible.src, attributes);
    }
  }, []);

  return null;
}
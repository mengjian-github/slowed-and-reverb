"use client";

/**
 * One page_view per page the visitor opens, reported through the site's own
 * event helper at the moment the page renders (the visit itself). It draws
 * nothing; the Worker records it in D1.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { reportSiteEvent } from "@/lib/site-events";

export default function SiteEvents() {
  const pathname = usePathname();
  useEffect(() => {
    reportSiteEvent("page_view", { path: pathname || "/" });
  }, [pathname]);
  return null;
}
"use client";

/**
 * The site's header and footer. Every page renders both, so the brand, the
 * navigation and the small print are one piece of code for the whole site.
 */
import { useState } from "react";
import { usePathname } from "next/navigation";
import type { UiStrings } from "@/lib/ui-strings";
import { AccountArea } from "@/components/AccountArea";
import { EventBeacon } from "./EventBeacon";
import { SiteEvents } from "../SiteEvents";

export type ChromeConfig = {
  brandLogo?: string | null;
  nav?: { label: string; href: string }[];
  footerGroups?: {
    title?: string;
    heading?: string;
    links?: { label: string; href: string }[];
    items?: { label: string; href: string }[];
  }[];
  footerNote?: string | null;
};

type NavLink = { label: string; href: string };

const SECONDARY: NavLink[] = [
  { label: "Contact", href: "/contact/" },
  { label: "Privacy", href: "/privacy/" },
  { label: "Terms", href: "/terms/" },
  { label: "Refunds", href: "/refunds/" },
  { label: "Cookies", href: "/cookies/" },
];

function isCurrent(href: string, currentPath: string): boolean {
  const a = href.replace(/\/+$/, "") || "/";
  const b = (currentPath || "/").replace(/\/+$/, "") || "/";
  return a === b;
}

function groupLinks(group: NonNullable<ChromeConfig["footerGroups"]>[number]): NavLink[] {
  return group.links ?? group.items ?? [];
}

function groupTitle(group: NonNullable<ChromeConfig["footerGroups"]>[number]): string {
  return group.title ?? group.heading ?? "";
}

export function SiteHeader({
  config,
  strings,
  currentPath,
}: {
  config: ChromeConfig;
  strings: UiStrings;
  currentPath?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const here = pathname || currentPath || "/";
  const nav = config.nav ?? [];
  const brandMark = config.brandLogo || "/brand/logo.svg";

  return (
    <header className="site-header" data-open={open ? "true" : "false"}>
      <a className="skip-link" href="#main">
        {strings.skipToContent}
      </a>
      <EventBeacon />
      <SiteEvents />
      <div className="site-header-inner" data-node="nav">
        <a className="brand" href="/" aria-label={strings.navHome}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brandMark} alt="" width={30} height={30} />
          <span>{strings.footerHeading}</span>
        </a>
        <nav className="site-nav" aria-label="Main">
          {nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={isCurrent(item.href, here) ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="header-end">
          {/* Sign in at the header's right end, before the phone menu's toggle:
              /api/auth/config answers sign_in_ready, so the control is a real
              Google sign-in link on every page. */}
          <AccountArea />
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="menu-bars" aria-hidden="true" />
            {open ? strings.closeMenu : strings.menu}
          </button>
        </div>
      </div>
      <div className="site-menu" id="site-menu" hidden={!open}>
        {/* The menu's links exist only while it is open: a closed menu leaves no
            hidden copies of /contact/ and the other legal pages earlier in the
            document than the real links a visitor can see and click. */}
        {open ? (
          <nav aria-label="Menu">
            {nav.concat(SECONDARY).map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href, here) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
        ) : null}
      </div>
    </header>
  );
}

export function SiteFooter({
  config,
  strings,
}: {
  config: ChromeConfig;
  strings: UiStrings;
}) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <a className="brand" href="/">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={config.brandLogo || "/brand/logo.svg"} alt="" width={26} height={26} />
            <span>{strings.footerHeading}</span>
          </a>
          <p className="footer-note">{config.footerNote || strings.footerSmallprint}</p>
        </div>
        <div className="footer-groups">
          {groups.map((group) => (
            <div className="footer-group" key={groupTitle(group)}>
              {groupTitle(group) ? <h3>{groupTitle(group)}</h3> : null}
              <ul>
                {groupLinks(group).map((link) => (
                  <li key={`${groupTitle(group)}-${link.href}-${link.label}`}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="footer-base">
        <p>{strings.footerSmallprint}</p>
        <nav className="footer-legal" aria-label="Legal">
          {SECONDARY.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <p className="footer-attribution" data-shipsite-attribution="">
          <a href="https://shipsite.ai" rel="noreferrer noopener" target="_blank">
            Built with ShipSite
          </a>
        </p>
      </div>
    </footer>
  );
}
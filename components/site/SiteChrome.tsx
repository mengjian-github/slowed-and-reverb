"use client";

import { useState } from "react";
import type { SiteConfig } from "@/lib/site-config";

// The site's header and footer. Every page renders both, so the chrome is one
// edge, one set of links and one phone menu across the whole site.
export type ChromeProps = {
  config: SiteConfig;
  language?: string;
  currentPath?: string;
};

const EXTRA_LINKS = [{ label: "Contact", href: "/contact/" }];

function isCurrent(href: string, currentPath: string) {
  if (!currentPath) return false;
  const a = href.replace(/\/$/, "");
  const b = currentPath.replace(/\/$/, "");
  return a === b;
}

export function SiteHeader({ config, currentPath = "/" }: ChromeProps) {
  const [open, setOpen] = useState(false);
  const navLinks = [
    ...(config.nav ?? []).filter((l) => l.href !== "/"),
    ...EXTRA_LINKS.filter((l) => !(config.nav ?? []).some((n) => n.href === l.href)),
  ].slice(0, 4);
  const menuLinks = [
    ...navLinks,
    ...(config.footerGroups ?? []).flatMap((g) => g.links ?? []),
  ].filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i);

  return (
    <header className="bar" data-chrome="header">
      <div className="wrap bar-in">
        <a className="brand" href="/" aria-label={config.brandName}>
          <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={30} height={30} />
          <span className="wordmark">{config.brandName}</span>
        </a>
        <nav className="navlinks" aria-label="Main">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={isCurrent(link.href, currentPath) ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="right">
          <a className="top-cta" href="/#tool">
            Slow a song
          </a>
          <button
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-controls="phone-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span aria-hidden="true">{open ? "×" : "☰"}</span>
            <span className="menu-word">Menu</span>
          </button>
        </div>
      </div>
      <div className="phone-menu" id="phone-menu" hidden={!open}>
        <ul className="wrap">
          {menuLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                aria-current={isCurrent(link.href, currentPath) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: ChromeProps) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="f">
      <div className="wrap fin">
        <div className="fgroups">
          {groups.map((group) => (
            <div className="fgroup" key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {(group.links ?? []).map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="fgroup fbrand">
            <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={26} height={26} />
            <p>{config.brandName}</p>
          </div>
        </div>
        <p className="fnote">{config.footerNote}</p>
        <p className="fsmall">
          © {new Date().getFullYear()} {config.brandName}
        </p>
      </div>
    </footer>
  );
}
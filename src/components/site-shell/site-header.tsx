"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { archiveNavigation } from "@/lib/archive-navigation";
import { PageContainer } from "./page-container";

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="global-header">
      <PageContainer className="global-header__masthead">
        <Link
          className="archive-brand"
          href="/"
          aria-label="HEROBRINE — THE LEGACY ARCHIVE home"
          onClick={() => setMenuOpen(false)}
        >
          <span className="archive-brand__seal" aria-hidden="true">
            H
          </span>
          <span className="archive-brand__wording">
            <span className="archive-brand__name">HEROBRINE</span>
            <span className="archive-brand__descriptor">
              THE LEGACY ARCHIVE
            </span>
          </span>
        </Link>
        <p className="global-header__identity">
          PERSONAL ARCHIVE <strong>HerobrineSiva</strong>
        </p>
        <button
          className="nav-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-controls="global-navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="nav-toggle__icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="nav-toggle__label">{menuOpen ? "CLOSE" : "MENU"}</span>
        </button>
      </PageContainer>
      <div
        className={`global-header__navigation${menuOpen ? " is-open" : ""}`}
        id="global-navigation"
      >
        <PageContainer>
          <nav aria-label="Primary navigation">
            <ul className="global-navigation__list">
              {archiveNavigation.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    className="global-navigation__link"
                    href={href}
                    aria-current={
                      pathname === href ||
                      (href !== "/" && pathname.startsWith(`${href}/`))
                        ? "page"
                        : undefined
                    }
                    onClick={() => setMenuOpen(false)}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </PageContainer>
      </div>
    </header>
  );
}
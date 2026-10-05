"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { signOutAction } from "@/features/auth/server/actions";
import type { AuthSession } from "@/features/auth/types";
import { adminModuleTitles, adminNavigationGroups } from "@/features/admin/data";

type AdminShellProps = {
  session: AuthSession;
  children: React.ReactNode;
};

export function AdminShell({ session, children }: AdminShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const currentTitle = useMemo(() => {
    const match = pathname.replace(/^\/admin\/?/, "");
    if (!match) {
      return "Dashboard";
    }

    return adminModuleTitles[match] ?? "Archive Module";
  }, [pathname]);

  return (
    <div className="admin-shell">
      <aside className={`admin-shell__sidebar${menuOpen ? " is-open" : ""}`}>
        <div className="admin-shell__identity">
          <p className="page-eyebrow">PRIVATE WORKSHOP</p>
          <h2>THE LEGACY</h2>
        </div>

        <nav aria-label="Admin navigation" className="admin-nav">
          {adminNavigationGroups.map((group) => (
            <div key={group.title} className="admin-nav__group">
              <p className="admin-nav__title">{group.title}</p>
              <ul>
                {group.items.map(({ href, label }) => {
                  const isCurrent = pathname === href || pathname.startsWith(`${href}/`);

                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        className={`admin-nav__link${isCurrent ? " is-current" : ""}`}
                        aria-current={isCurrent ? "page" : undefined}
                        onClick={() => setMenuOpen(false)}
                      >
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <form action={signOutAction} className="admin-shell__signout">
          <button type="submit" className="admin-action-button admin-action-button--ghost">
            Sign out
          </button>
        </form>
      </aside>

      <div className="admin-shell__main">
        <header className="admin-shell__header">
          <div className="admin-shell__heading">
            <p className="page-eyebrow">OWNER ACCESS / ARCHIVE</p>
            <h1 className="page-title">{currentTitle}</h1>
          </div>

          <div className="admin-shell__status" aria-live="polite">
            <span className="admin-status-badge">{session.role.toUpperCase()}</span>
            <span className="admin-status-label">Authenticated</span>
          </div>

          <button
            type="button"
            className="admin-mobile-toggle"
            aria-label={menuOpen ? "Close admin menu" : "Open admin menu"}
            aria-expanded={menuOpen}
            aria-controls="admin-shell-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Menu
          </button>
        </header>

        <main className="admin-shell__content">{children}</main>
      </div>
    </div>
  );
}

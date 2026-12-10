"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { signOutAction } from "@/features/auth/server/actions";
import type { AuthSession } from "@/features/auth/types";
import { adminModuleTitles } from "@/features/admin/data";

type AdminShellProps = {
  session: AuthSession;
  children: React.ReactNode;
};

export function AdminShell({ session, children }: AdminShellProps) {
  const pathname = usePathname();

  const currentTitle = useMemo(() => {
    const match = pathname.replace(/^\/admin\/?/, "");
    if (!match) {
      return "Dashboard";
    }

    return adminModuleTitles[match] ?? "Archive Module";
  }, [pathname]);

  return (
    <div className="admin-shell">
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

          <form action={signOutAction} className="admin-shell__signout">
            <button type="submit" className="admin-action-button admin-action-button--ghost">
              Sign out
            </button>
          </form>
        </header>

        <main className="admin-shell__content">{children}</main>
      </div>
    </div>
  );
}

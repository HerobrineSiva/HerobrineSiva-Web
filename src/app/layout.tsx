import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-shell/site-header";
import { getAuthState } from "@/features/auth/server/provider";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";
import "./globals.css";

export const metadata: Metadata = {
  title: "HEROBRINE — THE LEGACY ARCHIVE",
  description: "THE JOURNEY OF BECOMING LEGENDARY",
  verification: {
    google: "knUBhr2l6ij7jQDMqFfdiKh4phKD2hgI35bEDwr9QcY",
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const authState = await getAuthState();
  const isPrivileged =
    authState.status === "authenticated" &&
    (authState.session.role === "owner" || authState.session.role === "admin");
  const ownerNavigationState =
    authState.status === "mfa_required" &&
    (authState.session.role === "owner" || authState.session.role === "admin")
      ? "mfa-required"
      : isPrivileged &&
          authState.session.aal === 2 &&
          authState.session.mfaVerified === true
        ? "verified"
        : "unauthenticated";

  return (
    <html lang="en">
      <body>
        <div className="archive-app">
          <SiteHeader
            ownerNavigationState={ownerNavigationState}
            ownerNavigationExpiresAt={
              ownerNavigationState === "verified" &&
              authState.status === "authenticated"
                ? authState.session.expiresAt
                : undefined
            }
          />
          {children}
          <VisitorAnalytics />
        </div>
      </body>
    </html>
  );
}

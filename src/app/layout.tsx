import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-shell/site-header";
import { getAuthState } from "@/features/auth/server/provider";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";
import "./globals.css";

const siteUrl = "https://herobrinesiva-web.vercel.app";

const personStructuredData = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": `${siteUrl}/#person`,
  name: "Sivasakthi Rajan S",
  alternateName: ["HerobrineSiva", "@HerobrineSiva"],
  url: siteUrl,
  description:
    "Sivasakthi Rajan S, who uses the online handle HerobrineSiva, is a Computer Science and Engineering student at Rajalakshmi Engineering College in Chennai, Tamil Nadu, India. HerobrineSiva is his personal online identity, managed and operated by him.",
  jobTitle: "Computer Science and Engineering Student",
  affiliation: {
    "@type": "CollegeOrUniversity",
    name: "Rajalakshmi Engineering College",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Chennai",
      addressRegion: "Tamil Nadu",
      addressCountry: "IN",
    },
  },
  sameAs: [
    "https://github.com/HerobrineSiva",
    "https://www.linkedin.com/in/herobrinesiva",
  ],
};

const personStructuredDataJson = JSON.stringify(personStructuredData).replace(
  /</g,
  "\\u003c",
);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "HerobrineSiva | Sivasakthi Rajan S",
    template: "%s | HerobrineSiva",
  },
  description:
    "The official personal website of Sivasakthi Rajan S, known online as HerobrineSiva, a Computer Science and Engineering student at Rajalakshmi Engineering College.",
  applicationName: "HerobrineSiva",
  creator: "Sivasakthi Rajan S",
  publisher: "HerobrineSiva",
  keywords: [
    "HerobrineSiva",
    "Sivasakthi Rajan S",
    "HerobrineSiva official website",
    "HerobrineSiva developer",
    "Computer Science and Engineering student",
    "Rajalakshmi Engineering College",
  ],
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "HerobrineSiva",
    title: "HerobrineSiva | Sivasakthi Rajan S",
    description:
      "The official personal website of Sivasakthi Rajan S, known online as HerobrineSiva.",
  },
  twitter: {
    card: "summary",
    title: "HerobrineSiva | Sivasakthi Rajan S",
    description:
      "The official personal website of Sivasakthi Rajan S, known online as HerobrineSiva.",
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: personStructuredDataJson }}
        />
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

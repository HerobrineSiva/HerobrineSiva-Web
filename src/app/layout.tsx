import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-shell/site-header";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";
import "./globals.css";

export const metadata: Metadata = {
  title: "HEROBRINE — THE LEGACY ARCHIVE",
  description: "THE JOURNEY OF BECOMING LEGENDARY",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <div className="archive-app">
          <SiteHeader />
          {children}
          <VisitorAnalytics />
        </div>
      </body>
    </html>
  );
}

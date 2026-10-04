import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HEROBRINE — THE LEGACY ARCHIVE",
  description: "THE JOURNEY OF BECOMING LEGENDARY",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

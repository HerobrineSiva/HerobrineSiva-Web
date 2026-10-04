import type { Metadata } from "next";
import { AccessDenied } from "@/features/auth/components/access-denied";

export const metadata: Metadata = {
  title: "Access Denied — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default function AccessDeniedPage() {
  return <AccessDenied />;
}
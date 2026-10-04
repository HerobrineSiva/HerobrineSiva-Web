import type { Metadata } from "next";
import { AdminAccessPanel } from "@/features/auth/components/admin-access-panel";
import { requireAdmin } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner Access — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await requireAdmin("/admin");
  return <AdminAccessPanel session={session} />;
}
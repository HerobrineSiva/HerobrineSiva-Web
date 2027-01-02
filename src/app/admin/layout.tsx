import type { Metadata } from "next";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { requireAdmin } from "@/features/auth/server/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireAdmin("/admin");

  return <AdminShell session={session}>{children}</AdminShell>;
}

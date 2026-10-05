import { AdminDashboard } from "@/features/admin/components/admin-dashboard";

export const metadata = {
  title: "Dashboard — HEROBRINE — THE LEGACY ARCHIVE",
  robots: { index: false, follow: false },
};

export default function AdminHomePage() {
  return <AdminDashboard />;
}
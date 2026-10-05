import { adminModuleTitles } from "@/features/admin/data";
import { AdminSectionPlaceholder } from "@/features/admin/components/admin-section-placeholder";

export default function AdminSettingsPage() {
  return <AdminSectionPlaceholder title={adminModuleTitles.settings} />;
}

import { adminModuleTitles } from "@/features/admin/data";
import { AdminSectionPlaceholder } from "@/features/admin/components/admin-section-placeholder";

export default function AdminGuestbookPage() {
  return <AdminSectionPlaceholder title={adminModuleTitles.guestbook} />;
}

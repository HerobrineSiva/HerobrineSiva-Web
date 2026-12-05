import { SocialLinksManager } from "@/features/socials/components/social-links-manager";
import { getAdminSocialLinks } from "@/features/socials/server/admin-repository";

export default async function AdminSocialsPage() {
  const data = await getAdminSocialLinks();
  return <SocialLinksManager data={data} />;
}

import type { Metadata } from "next";
import { ProfileView } from "@/features/profile/components/profile-view";
import { getPublicProfileStudio } from "@/features/profile/server/public-profile-studio";
import { listPublicSocialLinks } from "@/features/profile/server/public-social-links";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  alternates: { canonical: "/profile" },
  title: "PROFILE — HEROBRINE — THE LEGACY ARCHIVE",
};

export default async function ProfilePage() {
  const [studio, socialLinks] = await Promise.all([
    getPublicProfileStudio(),
    listPublicSocialLinks(),
  ]);

  if (studio.status !== "ready") {
    return null;
  }

  return (
    <main>
      <ProfileView
        avatarUrl={studio.avatarUrl}
        config={studio.config}
        socialLinks={socialLinks}
        viewport="responsive"
      />
    </main>
  );
}

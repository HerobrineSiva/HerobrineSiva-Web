import type { Metadata } from "next";
import { ProfileHero } from "@/features/profile/components/profile-hero";
import { ProfileIdentity } from "@/features/profile/components/profile-identity";
import { ProfileMission } from "@/features/profile/components/profile-mission";
import { ProfileOverview } from "@/features/profile/components/profile-overview";
import { ProfileSkills } from "@/features/profile/components/profile-skills";
import { PageContainer } from "@/components/site-shell/page-container";

export const metadata: Metadata = {
  title: "PROFILE — HEROBRINE — THE LEGACY ARCHIVE",
};

export default function ProfilePage() {
  return (
    <main className="profile-page">
      <PageContainer>
        <ProfileHero />
        <div className="profile-content-grid">
          <ProfileOverview />
          <ProfileIdentity />
          <ProfileSkills />
        </div>
        <ProfileMission />
      </PageContainer>
    </main>
  );
}
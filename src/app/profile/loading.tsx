import { PageContainer } from "@/components/site-shell/page-container";
import { ProfileHero } from "@/features/profile/components/profile-hero";
import { ProfileIdentity } from "@/features/profile/components/profile-identity";
import { ProfileMission } from "@/features/profile/components/profile-mission";
import { ProfileOverview } from "@/features/profile/components/profile-overview";
import { ProfileSkills } from "@/features/profile/components/profile-skills";

export default function ProfileLoading() {
  return (
    <main aria-busy="true" className="profile-page">
      <PageContainer>
        <ProfileHero />
        <div className="profile-content-grid">
          <ProfileOverview />
          <ProfileIdentity />
          <ProfileSkills />
        </div>
        <section
          aria-labelledby="profile-social-links-loading-title"
          className="profile-section profile-social-links"
        >
          <header className="profile-section__heading">
            <p className="page-eyebrow">04 / CONNECT</p>
            <h2
              className="profile-section__title"
              id="profile-social-links-loading-title"
            >
              Social links
            </h2>
          </header>
          <p className="profile-social-links__message" role="status">
            Loading public social links…
          </p>
        </section>
        <ProfileMission />
      </PageContainer>
    </main>
  );
}

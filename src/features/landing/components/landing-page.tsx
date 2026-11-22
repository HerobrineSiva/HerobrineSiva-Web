import { ArchiveIdentity } from "@/features/landing/components/archive-identity";
import { FeaturedAchievements } from "@/features/landing/components/featured-achievements";
import { FeaturedAreas } from "@/features/landing/components/featured-areas";
import { FeaturedCertificates } from "@/features/landing/components/featured-certificates";
import { LandingIntroduction } from "@/features/landing/components/landing-introduction";

export function LandingPage() {
  return (
    <main className="landing-page">
      <ArchiveIdentity />
      <LandingIntroduction />
      <FeaturedAreas />
      <FeaturedAchievements />
      <FeaturedCertificates />
    </main>
  );
}
import type { Metadata } from "next";
import { PageContainer } from "@/components/site-shell/page-container";
import { HallOfFameFeed } from "@/features/hall-of-fame/components/hall-of-fame-feed";
import { getPublicHallOfFameFeed } from "@/features/hall-of-fame/server/public-repository";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Hall of Fame — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/hall-of-fame" },
  description:
    "A personal collection of photographs, achievements, experiences, and moments worth remembering.",
};

export default async function HallOfFamePage() {
  const result = await getPublicHallOfFameFeed();
  return (
    <main className="hall-of-fame-page">
      <PageContainer>
        <header className="hall-of-fame-heading">
          <p className="page-eyebrow">ARCHIVE</p>
          <span aria-hidden="true" className="hall-of-fame-heading__rule" />
          <h1>HALL OF FAME</h1>
          <p>
            Moments that shaped the journey. Achievements, small victories, and
            memories kept close.
          </p>
        </header>
        <HallOfFameFeed initialResult={result} />
      </PageContainer>
    </main>
  );
}

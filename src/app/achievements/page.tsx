import type { Metadata } from "next";
import { AchievementArchive } from "@/features/achievements/components/achievement-archive";

export const metadata: Metadata = {
  title: "Achievements — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/achievements" },
  description:
    "A verified archive of achievements and evidence in HerobrineSiva's journey.",
};

export default function AchievementsPage() {
  return <AchievementArchive />;
}

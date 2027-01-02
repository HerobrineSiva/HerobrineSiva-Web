import type { Metadata } from "next";
import { Suspense } from "react";
import {
  SkillArchive,
  SkillArchiveLoading,
} from "@/features/skills/components/skill-archive";

export const metadata: Metadata = {
  title: "Skills — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/skills" },
  description:
    "A verified archive of capabilities and their connected records in HerobrineSiva's journey.",
};

export default function SkillsPage() {
  return (
    <Suspense fallback={<SkillArchiveLoading />}>
      <SkillArchive />
    </Suspense>
  );
}

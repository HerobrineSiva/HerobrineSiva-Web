import type { Metadata } from "next";
import { KnowledgeExplorer } from "@/features/knowledge/components/knowledge-explorer";
import { getPublicKnowledgeTree } from "@/features/knowledge/server/public-repository";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Knowledge — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/knowledge" },
  description:
    "Explore HerobrineSiva's hierarchical knowledge archive, notes, and curated references.",
};

export default async function KnowledgePage() {
  const result = await getPublicKnowledgeTree();
  return <KnowledgeExplorer result={result} />;
}

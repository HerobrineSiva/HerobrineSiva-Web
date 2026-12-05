import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KnowledgeDetail } from "@/features/knowledge/components/knowledge-detail";
import { getPublicKnowledgeBranchBySlug } from "@/features/knowledge/server/public-repository";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type KnowledgeBranchRouteProps = PageProps<"/knowledge/[slug]">;

export async function generateMetadata({
  params,
}: KnowledgeBranchRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPublicKnowledgeBranchBySlug(slug);

  return {
    title: detail
      ? `${detail.node.title} — Knowledge — HEROBRINE — THE LEGACY ARCHIVE`
      : "Knowledge branch not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: detail?.node.description ?? undefined,
  };
}

export default async function KnowledgeBranchPage({
  params,
}: KnowledgeBranchRouteProps) {
  const { slug } = await params;
  const detail = await getPublicKnowledgeBranchBySlug(slug);

  if (!detail) {
    notFound();
  }

  return <KnowledgeDetail detail={detail} />;
}

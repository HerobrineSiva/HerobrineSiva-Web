import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/features/sections/components/section-placeholder";
import { homepagePreviewAreas } from "@/features/landing/landing-data";
import { archiveSections } from "@/lib/archive-navigation";

export default async function ArchiveSectionPage({
  params,
}: PageProps<"/[section]">) {
  const { section } = await params;
  const selectedSection =
    archiveSections.find(({ slug }) => slug === section) ??
    homepagePreviewAreas.find(({ slug }) => slug === section);

  if (!selectedSection) {
    notFound();
  }

  return <SectionPlaceholder title={selectedSection.label} />;
}
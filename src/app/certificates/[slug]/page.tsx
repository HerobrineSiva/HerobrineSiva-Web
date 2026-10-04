import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CertificateDetail } from "@/features/certificates/components/certificate-detail";
import { getCertificateBySlug } from "@/features/certificates/data/certificates";

type CertificateRouteProps = PageProps<"/certificates/[slug]">;

export async function generateMetadata({ params }: CertificateRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const certificate = getCertificateBySlug(slug);

  return {
    title: certificate
      ? `${certificate.title} — Certificates — HEROBRINE — THE LEGACY ARCHIVE`
      : "Certificate not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: certificate?.description,
  };
}

export default async function CertificatePage({
  params,
}: CertificateRouteProps) {
  const { slug } = await params;
  const certificate = getCertificateBySlug(slug);

  if (!certificate) {
    notFound();
  }

  return <CertificateDetail certificate={certificate} />;
}
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/site-shell/page-container";
import { CertificateDetail } from "@/features/certificates/components/certificate-detail";
import { getCertificateDetail } from "@/features/certificates/data/certificates";

// Signed storage URLs last five minutes; never cache this page beyond them.
export const dynamic = "force-dynamic";
export const revalidate = 0;

type CertificateRouteProps = PageProps<"/certificates/[slug]">;

export async function generateMetadata({
  params,
}: CertificateRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getCertificateDetail(slug);

  if (result.status !== "ready") {
    return {
      title: "Certificates — HEROBRINE — THE LEGACY ARCHIVE",
    };
  }

  return {
    title: `${result.certificate.title} — Certificates — HEROBRINE — THE LEGACY ARCHIVE`,
    description: result.certificate.description,
    alternates: { canonical: `/certificates/${encodeURIComponent(slug)}` },
  };
}

export default async function CertificatePage({
  params,
}: CertificateRouteProps) {
  const { slug } = await params;
  const result = await getCertificateDetail(slug);

  if (result.status === "error") {
    return (
      <main className="certificate-page certificate-detail-page">
        <PageContainer>
          <Link className="certificate-back-link" href="/certificates">
            <span aria-hidden="true">←</span> All certificates
          </Link>
          <section className="certificate-detail archive-surface" role="alert">
            <p className="page-eyebrow">ARCHIVE STATUS / UNAVAILABLE</p>
            <h1 className="page-title">Certificate temporarily unavailable</h1>
            <p className="certificate-detail__description">
              The public certificate record could not be loaded at this time. Please try again later.
            </p>
          </section>
        </PageContainer>
      </main>
    );
  }

  if (result.status === "not_found") {
    notFound();
  }

  return <CertificateDetail certificate={result.certificate} />;
}

import { PageContainer } from "@/components/site-shell/page-container";
import { CertificateCard } from "@/features/certificates/components/certificate-card";
import { getFeaturedCertificates } from "@/features/certificates/data/certificates";

export function FeaturedCertificates() {
  const certificates = getFeaturedCertificates();

  if (certificates.length === 0) {
    return null;
  }

  return (
    <section
      className="landing-section featured-certificates"
      aria-labelledby="featured-certificates-title"
    >
      <PageContainer>
        <header className="landing-section__header">
          <div>
            <p className="page-eyebrow">SELECTED CREDENTIALS</p>
            <h2 className="landing-section__title" id="featured-certificates-title">
              Featured certificates
            </h2>
          </div>
        </header>
        <ul className="certificate-list">
          {certificates.map((certificate) => (
            <li key={certificate.id}>
              <CertificateCard certificate={certificate} />
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}
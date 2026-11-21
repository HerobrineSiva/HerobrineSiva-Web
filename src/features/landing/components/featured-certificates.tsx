import { PageContainer } from "@/components/site-shell/page-container";
import { CertificateCard } from "@/features/certificates/components/certificate-card";
import { getFeaturedCertificates } from "@/features/certificates/data/certificates";

export async function FeaturedCertificates() {
  const result = await getFeaturedCertificates();

  if (result.status === "error") {
    return null;
  }

  if (result.records.length === 0) {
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
            <h2
              className="landing-section__title"
              id="featured-certificates-title"
            >
              Featured certificates
            </h2>
          </div>
        </header>
        <ul className="certificate-list">
          {result.records.map((certificate) => (
            <li key={certificate.id}>
              <CertificateCard certificate={certificate} />
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}

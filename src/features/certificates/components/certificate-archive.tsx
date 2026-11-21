import { PageContainer } from "@/components/site-shell/page-container";
import { CertificateCard } from "@/features/certificates/components/certificate-card";
import { CertificateEmptyState } from "@/features/certificates/components/certificate-empty-state";
import { getCertificateArchiveState } from "@/features/certificates/data/certificates";

export async function CertificateArchive() {
  const state = await getCertificateArchiveState();

  return (
    <main className="certificate-page">
      <PageContainer>
        <header className="certificate-page__header">
          <p className="page-eyebrow">ARCHIVE / CREDENTIALS</p>
          <h1 className="page-title">Certificates</h1>
          <p className="certificate-page__intro">
            A considered record of credentials and the evidence behind them,
            preserved as part of HerobrineSiva’s archive.
          </p>
        </header>
        <section aria-labelledby="certificate-collection-title">
          <div className="certificate-collection-heading">
            <div>
              <p className="page-eyebrow">THE RECORD</p>
              <h2 id="certificate-collection-title">Credential archive</h2>
            </div>
            <p>Only verified, public records are shown.</p>
          </div>
          {state.status === "loading" ? (
            <p className="certificate-state-message" role="status">
              Loading the certificate archive...
            </p>
          ) : state.status === "error" ? (
            <p className="certificate-state-message" role="alert">
              {state.message}
            </p>
          ) : state.status === "empty" ? (
            <CertificateEmptyState />
          ) : (
            <ul className="certificate-list">
              {state.records.map((certificate) => (
                <li key={certificate.id}>
                  <CertificateCard certificate={certificate} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageContainer>
    </main>
  );
}

import Image from "next/image";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import type { Certificate } from "@/features/certificates/types";

type CertificateDetailProps = {
  certificate: Certificate;
};

const relationshipGroups = [
  ["Related achievements", "relatedAchievements"],
  ["Related skills", "relatedSkills"],
  ["Related projects", "relatedProjects"],
] as const;

export function CertificateDetail({ certificate }: CertificateDetailProps) {
  const relationships = relationshipGroups.flatMap(([label, key]) => {
    const records = certificate[key];
    return records.length > 0 ? [{ label, records }] : [];
  });

  return (
    <main className="certificate-page certificate-detail-page">
      <PageContainer>
        <Link className="certificate-back-link" href="/certificates">
          <span aria-hidden="true">←</span> All certificates
        </Link>
        <article className="certificate-detail">
          <header className="certificate-detail__header archive-surface">
            <p className="page-eyebrow">CERTIFICATE / {certificate.status.toUpperCase()}</p>
            <h1 className="page-title">{certificate.title}</h1>
            <p className="certificate-detail__issuer">{certificate.organization}</p>
            <p className="certificate-detail__description">{certificate.description}</p>
            <dl className="certificate-detail__metadata">
              {certificate.date && (
                <div>
                  <dt>Issued</dt>
                  <dd>{certificate.date}</dd>
                </div>
              )}
              {certificate.credentialId && (
                <div>
                  <dt>Credential reference</dt>
                  <dd>{certificate.credentialId}</dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>{certificate.status}</dd>
              </div>
            </dl>
            {certificate.tags.length > 0 && (
              <ul className="certificate-card__tags" aria-label="Certificate tags">
                {certificate.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            )}
          </header>
          {(certificate.certificateUrl || certificate.media) && (
            <section
              className="certificate-detail__evidence"
              aria-labelledby="certificate-evidence-title"
            >
              <p className="page-eyebrow">EVIDENCE</p>
              <h2 id="certificate-evidence-title">Certificate evidence</h2>
              {certificate.media && (
                <div className="certificate-detail__media">
                  <Image
                    src={certificate.media.src}
                    alt={certificate.media.alt}
                    fill
                    sizes="(max-width: 760px) 90vw, 55vw"
                    unoptimized
                  />
                </div>
              )}
              {certificate.certificateUrl && (
                <a
                  className="certificate-detail__evidence-link"
                  href={certificate.certificateUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open certificate evidence <span aria-hidden="true">↗</span>
                </a>
              )}
            </section>
          )}
          {relationships.map(({ label, records }) => (
            <section className="certificate-detail__relationships" key={label}>
              <p className="page-eyebrow">CONNECTED RECORDS</p>
              <h2>{label}</h2>
              <ul>
                {records.map((record) => (
                  <li key={record.id}>
                      <Link href={record.href}>{record.label}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      </PageContainer>
    </main>
  );
}
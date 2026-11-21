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

function formatIssuedDate(issuedOn: string | null) {
  if (!issuedOn) return null;
  try {
    return new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(`${issuedOn}T00:00:00Z`));
  } catch {
    return issuedOn;
  }
}

export function CertificateDetail({ certificate }: CertificateDetailProps) {
  const relationships = relationshipGroups.flatMap(([label, key]) => {
    const records = certificate[key];
    return records.length > 0 ? [{ label, records }] : [];
  });
  const formattedDate = formatIssuedDate(certificate.issued_on);

  return (
    <main className="certificate-page certificate-detail-page">
      <PageContainer>
        <Link className="certificate-back-link" href="/certificates">
          <span aria-hidden="true">←</span> All certificates
        </Link>
        <article className="certificate-detail">
          <header className="certificate-detail__header archive-surface">
            <p className="page-eyebrow">
              CERTIFICATE / {certificate.status.toUpperCase()}
            </p>
            <h1 className="page-title">{certificate.title}</h1>
            <p className="certificate-detail__issuer">{certificate.issuer}</p>
            <p className="certificate-detail__description">
              {certificate.description}
            </p>
            <dl className="certificate-detail__metadata">
              {formattedDate && (
                <div>
                  <dt>Issued</dt>
                  <dd>{formattedDate}</dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>{certificate.status}</dd>
              </div>
            </dl>
          </header>
          {certificate.media && (
            <section
              className="certificate-detail__evidence"
              aria-labelledby="certificate-evidence-title"
            >
              <p className="page-eyebrow">EVIDENCE</p>
              <h2 id="certificate-evidence-title">Certificate evidence</h2>
              <div className="certificate-detail__media">
                <Image
                  src={certificate.media.src}
                  alt={certificate.media.alt}
                  fill
                  sizes="(max-width: 760px) 90vw, 55vw"
                  unoptimized
                />
              </div>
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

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
          <section className="certificate-detail__evidence" aria-labelledby="certificate-evidence-title">
            <p className="page-eyebrow">PRIMARY DOCUMENT</p>
            <h2 id="certificate-evidence-title">Certificate document</h2>
            {certificate.media ? (
              certificate.media.mediaType === "Image" ? (
                <div className="certificate-detail__media"><Image src={certificate.media.src} alt={certificate.media.alt} fill sizes="(max-width: 760px) 90vw, 70vw" unoptimized /></div>
              ) : (
                <div className="certificate-detail__pdf"><iframe title={`${certificate.title} PDF document`} src={certificate.media.src} /><a className="certificate-detail__evidence-link" href={certificate.media.src} target="_blank" rel="noreferrer">Open or download {certificate.media.filename}</a></div>
              )
            ) : <p className="certificate-detail__placeholder">No primary document has been archived for this certificate.</p>}
          </section>
          {certificate.supportingEvidence.length > 0 && (
            <section
              className="certificate-detail__evidence"
              aria-labelledby="certificate-evidence-title"
            >
              <p className="page-eyebrow">SUPPORTING EVIDENCE</p>
              <h2>Supporting evidence</h2>
              <ul>{certificate.supportingEvidence.map((item) => <li key={item.src}><a className="certificate-detail__evidence-link" href={item.src} target="_blank" rel="noreferrer">{item.mediaType === "Document" ? "Open PDF: " : "View image: "}{item.filename}</a></li>)}</ul>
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

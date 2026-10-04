import Image from "next/image";
import Link from "next/link";
import type { Certificate } from "@/features/certificates/types";

type CertificateCardProps = {
  certificate: Certificate;
};

export function CertificateCard({ certificate }: CertificateCardProps) {
  return (
    <article
      className="certificate-card archive-surface"
      aria-labelledby={`certificate-${certificate.slug}-title`}
    >
      <div className="certificate-card__artifact">
        {certificate.media ? (
          <Image
            className="certificate-card__media"
            src={certificate.media.src}
            alt={certificate.media.alt}
            fill
            sizes="(max-width: 760px) 90vw, 34vw"
            unoptimized
          />
        ) : (
          <div className="certificate-card__seal" aria-hidden="true">
            <span className="certificate-card__seal-mark">C</span>
            <span className="certificate-card__seal-label">ARCHIVE ARTIFACT</span>
          </div>
        )}
        <span className="certificate-card__artifact-code" aria-hidden="true">
          CERTIFICATE / RECORD
        </span>
      </div>
      <div className="certificate-card__content">
        <div className="certificate-card__metadata-line">
          {certificate.featured && (
            <span className="certificate-card__featured">FEATURED</span>
          )}
          <span className="certificate-card__status">
            <span aria-hidden="true" /> {certificate.status}
          </span>
        </div>
        <p className="page-eyebrow">{certificate.organization}</p>
        <h2 id={`certificate-${certificate.slug}-title`}>{certificate.title}</h2>
        <p className="certificate-card__description">{certificate.description}</p>
        <dl className="certificate-card__facts">
          {certificate.date && (
            <div>
              <dt>Issued</dt>
              <dd>{certificate.date}</dd>
            </div>
          )}
          {certificate.credentialId && (
            <div>
              <dt>Reference</dt>
              <dd>{certificate.credentialId}</dd>
            </div>
          )}
        </dl>
        {certificate.tags.length > 0 && (
          <ul className="certificate-card__tags" aria-label="Certificate tags">
            {certificate.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
        <Link
          className="certificate-card__link"
          href={`/certificates/${certificate.slug}`}
        >
          View certificate record <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
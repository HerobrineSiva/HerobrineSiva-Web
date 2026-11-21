import Image from "next/image";
import Link from "next/link";
import type { Certificate } from "@/features/certificates/types";

type CertificateCardProps = {
  certificate: Certificate;
};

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

export function CertificateCard({ certificate }: CertificateCardProps) {
  const formattedDate = formatIssuedDate(certificate.issued_on);

  return (
    <article
      className="certificate-card archive-surface"
      aria-labelledby={`certificate-${certificate.slug}-title`}
    >
      <div className="certificate-card__artifact">
        {certificate.media?.mediaType === "Image" ? (
          <Image
            className="certificate-card__media"
            src={certificate.media.src}
            alt={certificate.media.alt}
            fill
            sizes="(max-width: 760px) 90vw, 34vw"
            unoptimized
          />
        ) : certificate.media?.mediaType === "Document" ? (
          <div className="certificate-card__seal" aria-label="PDF certificate document"><span className="certificate-card__seal-mark">PDF</span><span className="certificate-card__seal-label">CERTIFICATE DOCUMENT</span></div>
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
        <p className="page-eyebrow">{certificate.issuer}</p>
        <h2 id={`certificate-${certificate.slug}-title`}>{certificate.title}</h2>
        <p className="certificate-card__description">{certificate.description}</p>
        {formattedDate && (
          <dl className="certificate-card__facts">
            <div>
              <dt>Issued</dt>
              <dd>{formattedDate}</dd>
            </div>
          </dl>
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

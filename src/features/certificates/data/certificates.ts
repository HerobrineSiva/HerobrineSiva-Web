import type {
  Certificate,
  CertificateArchiveState,
} from "@/features/certificates/types";

export const certificates: readonly Certificate[] = [];

export function getPublicCertificates() {
  return certificates.filter(
    (certificate) =>
      certificate.status === "Verified" && certificate.visibility === "Public",
  );
}

export function getFeaturedCertificates() {
  return getPublicCertificates().filter((certificate) => certificate.featured);
}

export function getCertificateBySlug(slug: string) {
  return getPublicCertificates().find((certificate) => certificate.slug === slug);
}

export function getCertificateArchiveState(): CertificateArchiveState {
  const records = getPublicCertificates();

  return records.length > 0 ? { status: "success", records } : { status: "empty" };
}
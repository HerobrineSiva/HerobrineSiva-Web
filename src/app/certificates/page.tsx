import type { Metadata } from "next";
import { CertificateArchive } from "@/features/certificates/components/certificate-archive";

// Archive cards may include short-lived primary-document URLs.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Certificates — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/certificates" },
  description:
    "A verified archive of certificates and evidence in HerobrineSiva's journey.",
};

export default function CertificatesPage() {
  return <CertificateArchive />;
}

import type { Metadata } from "next";
import { CertificateArchive } from "@/features/certificates/components/certificate-archive";

export const metadata: Metadata = {
  title: "Certificates — HEROBRINE — THE LEGACY ARCHIVE",
  description:
    "A verified archive of certificates and evidence in HerobrineSiva's journey.",
};

export default function CertificatesPage() {
  return <CertificateArchive />;
}
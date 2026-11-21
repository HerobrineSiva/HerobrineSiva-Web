import { CertificateManager } from "@/features/certificates/components/certificate-manager";
import { getAdminCertificateData } from "@/features/certificates/server/admin-repository";

type AdminCertificatesPageProps = {
  searchParams: Promise<{ edit?: string | string[] }>;
};

export default async function AdminCertificatesPage({ searchParams }: AdminCertificatesPageProps) {
  const query = await searchParams;
  const data = await getAdminCertificateData();

  if (data.status !== "ready") {
    return (
      <section className="admin-panel" aria-labelledby="certificate-unavailable-title">
        <p className="page-eyebrow">MODULE / CERTIFICATES</p>
        <h2 id="certificate-unavailable-title">Certificate storage unavailable</h2>
        <p role="alert">
          {data.status === "unavailable"
            ? "The Supabase database or authenticated admin database token is not configured. No records were created or changed."
            : "Certificate records could not be loaded. No records were changed."}
        </p>
      </section>
    );
  }

  const editValue = Array.isArray(query.edit) ? query.edit[0] : query.edit;
  return <CertificateManager data={data} initialEditId={editValue} />;
}

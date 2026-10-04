import { Surface } from "@/components/ui/surface";

export function CertificateEmptyState() {
  return (
    <Surface
      className="certificate-empty-state"
      aria-labelledby="certificate-empty-title"
    >
      <div className="certificate-empty-state__artifact" aria-hidden="true">
        <span>CERTIFICATE</span>
      </div>
      <div className="certificate-empty-state__copy">
        <p className="page-eyebrow">ARCHIVE STATUS / EMPTY</p>
        <h2 id="certificate-empty-title">No certificates recorded yet.</h2>
        <p>
          Verified credentials will appear here when added, with their issuer,
          issue date, and evidence when available.
        </p>
      </div>
    </Surface>
  );
}
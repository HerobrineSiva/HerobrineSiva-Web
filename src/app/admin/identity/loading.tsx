import { PageContainer } from "@/components/site-shell/page-container";

export default function AdminIdentityLoading() {
  return (
    <section aria-busy="true" className="admin-panel">
      <PageContainer>
        <p className="page-eyebrow">MODULE / IDENTITY STUDIO</p>
        <p className="achievement-admin-hint" role="status">
          Loading Visual Identity Studio…
        </p>
      </PageContainer>
    </section>
  );
}

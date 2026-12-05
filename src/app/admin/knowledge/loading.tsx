import { PageContainer } from "@/components/site-shell/page-container";

export default function AdminKnowledgeLoading() {
  return (
    <section aria-busy="true" className="admin-panel">
      <PageContainer>
        <p className="page-eyebrow">MODULE / KNOWLEDGE STUDIO</p>
        <p className="achievement-admin-hint" role="status">
          Loading Knowledge Studio…
        </p>
      </PageContainer>
    </section>
  );
}

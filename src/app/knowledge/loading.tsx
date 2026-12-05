import { PageContainer } from "@/components/site-shell/page-container";
import { Surface } from "@/components/ui/surface";

export default function KnowledgeLoading() {
  return (
    <main aria-busy="true" className="section-page">
      <PageContainer>
        <header className="section-page__heading">
          <p className="page-eyebrow">ARCHIVE SECTION / KNOWLEDGE</p>
          <h1 className="page-title">Knowledge Archive</h1>
        </header>
        <Surface className="section-placeholder">
          <p className="section-placeholder__message" role="status">
            Loading published knowledge branches…
          </p>
        </Surface>
      </PageContainer>
    </main>
  );
}

import { PageContainer } from "@/components/site-shell/page-container";

export default function ProjectsLoading() {
  return (
    <main className="projects-page" aria-busy="true">
      <PageContainer>
        <div className="projects-header">
          <div className="projects-header__title-block">
            <p className="page-eyebrow">ARCHIVE / BUILD LOG</p>
            <h1 className="page-title">Projects</h1>
          </div>
        </div>
        <div aria-label="Loading projects" className="hall-of-fame-loading" role="status">
          <span />
          <span />
          <span />
        </div>
      </PageContainer>
    </main>
  );
}

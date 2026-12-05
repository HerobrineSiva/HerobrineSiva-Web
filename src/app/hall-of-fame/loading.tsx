import { PageContainer } from "@/components/site-shell/page-container";

export default function HallOfFameLoading() {
  return (
    <main className="hall-of-fame-page" aria-busy="true">
      <PageContainer>
        <div className="hall-of-fame-heading">
          <p className="page-eyebrow">ARCHIVE</p>
          <span aria-hidden="true" className="hall-of-fame-heading__rule" />
          <h1>HALL OF FAME</h1>
        </div>
        <div aria-label="Loading memories" className="hall-of-fame-loading" role="status">
          <span />
          <span />
          <span />
        </div>
      </PageContainer>
    </main>
  );
}

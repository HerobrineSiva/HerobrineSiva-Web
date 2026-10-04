import { PageContainer } from "@/components/site-shell/page-container";

export function LandingIntroduction() {
  return (
    <section
      className="landing-section landing-introduction"
      aria-labelledby="landing-introduction-title"
      id="introduction"
    >
      <PageContainer>
        <div className="landing-introduction__grid">
          <header>
            <p className="page-eyebrow">BEHIND THE ARCHIVE</p>
            <h2
              className="landing-section__title"
              id="landing-introduction-title"
            >
              Learning by building, one step at a time.
            </h2>
          </header>
          <div className="landing-introduction__copy">
            <p className="landing-section__lead">
              I’m a first-year B.E. CSE student building skills, projects, and a
              long-term developer journey.
            </p>
            <p>
              This archive is designed to document what I learn and create as
              the work takes shape. New details will be added when there is
              something real to record.
            </p>
          </div>
        </div>
      </PageContainer>
    </section>
  );
}
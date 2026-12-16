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
              I’m Sivasakthi Rajan S, a first-year B.E. Computer Science and
              Engineering student at Rajalakshmi Engineering College, Chennai.
              HerobrineSiva is my personal online username and digital identity,
              which I own, manage, and operate.
            </p>
            <p>
              This archive is my official personal website, documenting the
              projects I build, the skills I develop, and the knowledge I
              explore throughout my developer journey.
            </p>
          </div>
        </div>
      </PageContainer>
    </section>
  );
}

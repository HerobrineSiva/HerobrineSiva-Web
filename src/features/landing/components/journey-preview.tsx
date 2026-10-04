import { PageContainer } from "@/components/site-shell/page-container";
import { journeyStages } from "@/features/landing/landing-data";

export function JourneyPreview() {
  return (
    <section
      className="landing-section journey-preview"
      aria-labelledby="journey-preview-title"
      id="journey-preview"
    >
      <PageContainer>
        <header className="landing-section__header">
          <div>
            <p className="page-eyebrow">A CONTINUING RECORD</p>
            <h2 className="landing-section__title" id="journey-preview-title">
              A journey still being written.
            </h2>
          </div>
          <p className="landing-section__summary">
            A simple framework for future learning notes, projects, and verified
            milestones. No history is published here yet.
          </p>
        </header>
        <ol className="journey-track">
          {journeyStages.map(({ title, description }, index) => (
            <li className="journey-track__step" key={title}>
              <span className="journey-track__index" aria-hidden="true">
                0{index + 1}
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </PageContainer>
    </section>
  );
}
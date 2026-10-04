import { PageContainer } from "@/components/site-shell/page-container";
import { FeatureAreaCard } from "@/features/landing/components/feature-area-card";
import { homepagePreviewAreas } from "@/features/landing/landing-data";

export function FeaturedAreas() {
  return (
    <section
      className="landing-section landing-featured"
      aria-labelledby="landing-featured-title"
      id="archive-areas"
    >
      <PageContainer>
        <header className="landing-section__header">
          <div>
            <p className="page-eyebrow">THE ARCHIVE, IN TIME</p>
            <h2 className="landing-section__title" id="landing-featured-title">
              Room for what comes next.
            </h2>
          </div>
          <p className="landing-section__summary">
            Each area opens to a clear placeholder until there is real material
            to add.
          </p>
        </header>
        <ul className="landing-area-grid">
          {homepagePreviewAreas.map((area, index) => (
            <li key={area.slug}>
              <FeatureAreaCard area={area} index={index + 1} />
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}
import Link from "next/link";
import type { homepagePreviewAreas } from "@/features/landing/landing-data";

type FeatureArea = (typeof homepagePreviewAreas)[number];

type FeatureAreaCardProps = {
  area: FeatureArea;
  index: number;
};

export function FeatureAreaCard({ area, index }: FeatureAreaCardProps) {
  return (
    <Link className="landing-area-card archive-surface" href={`/${area.slug}`}>
      <span className="landing-area-card__index" aria-hidden="true">
        0{index}
      </span>
      <span className="landing-area-card__status">IN PREPARATION</span>
      <h3>{area.label}</h3>
      <p>{area.description}</p>
      <span className="landing-area-card__action">
        Open placeholder <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
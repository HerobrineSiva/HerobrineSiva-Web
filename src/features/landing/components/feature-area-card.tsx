import Link from "next/link";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";
import type { homepagePreviewAreas } from "@/features/landing/landing-data";

type FeatureArea = (typeof homepagePreviewAreas)[number];

type FeatureAreaCardProps = {
  area: FeatureArea;
  index: number;
};

export function FeatureAreaCard({ area, index }: FeatureAreaCardProps) {
  return (
    <ShimmerReveal revealKey={area.slug}>
      <Link className="landing-area-card archive-surface" href={`/${area.slug}`}>
        <span className="landing-area-card__index" aria-hidden="true">
          0{index}
        </span>
        <span className="landing-area-card__status">{area.status}</span>
        <h3>{area.label}</h3>
        <p>{area.description}</p>
        <span className="landing-area-card__action">
          {area.actionLabel} <span aria-hidden="true">→</span>
        </span>
      </Link>
    </ShimmerReveal>
  );
}
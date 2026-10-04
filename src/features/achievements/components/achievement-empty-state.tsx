import Link from "next/link";
import { Surface } from "@/components/ui/surface";

export function AchievementEmptyState() {
  return (
    <Surface className="achievement-empty-state" aria-labelledby="achievement-empty-title">
      <div className="achievement-empty-state__artifact" aria-hidden="true">
        <span>THE LEGACY</span>
      </div>
      <div className="achievement-empty-state__copy">
        <p className="page-eyebrow">ARCHIVE STATUS / EMPTY</p>
        <h2 id="achievement-empty-title">No achievements recorded yet.</h2>
        <p>
          Verified milestones and their evidence will appear here when they are
          recorded.
        </p>
        <Link className="achievement-empty-state__link" href="/profile">
          Begin your legacy <span aria-hidden="true">→</span>
        </Link>
      </div>
    </Surface>
  );
}
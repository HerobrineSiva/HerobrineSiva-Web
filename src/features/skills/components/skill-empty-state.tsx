import { Surface } from "@/components/ui/surface";

export function SkillEmptyState() {
  return (
    <Surface
      className="skill-empty-state"
      aria-labelledby="skill-empty-title"
    >
      <div className="skill-empty-state__artifact" aria-hidden="true">
        <span>CAPABILITY</span>
        <span>RECORD / 00</span>
      </div>
      <div className="skill-empty-state__copy">
        <p className="page-eyebrow">ARCHIVE STATUS / AWAITING RECORDS</p>
        <h2 id="skill-empty-title">No verified skills recorded yet.</h2>
        <p>
          Documented capabilities will appear here with their context, level,
          and connected archive records once they have been verified.
        </p>
      </div>
    </Surface>
  );
}
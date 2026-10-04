"use client";

export default function SkillsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="skill-page">
      <div className="page-container">
        <section className="skill-state-message" role="alert">
          <p>The skills archive could not be loaded.</p>
          <button className="skill-retry-button" type="button" onClick={reset}>
            Retry loading archive
          </button>
        </section>
      </div>
    </main>
  );
}
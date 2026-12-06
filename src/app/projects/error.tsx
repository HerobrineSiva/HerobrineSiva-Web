"use client";

export default function ProjectsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="projects-page">
      <section className="hall-of-fame-state" role="alert">
        <p className="page-eyebrow">ARCHIVE / PROJECTS</p>
        <h1>Projects could not be opened.</h1>
        <p>Please try again in a moment.</p>
        <button
          className="hall-of-fame-text-button"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </section>
    </main>
  );
}

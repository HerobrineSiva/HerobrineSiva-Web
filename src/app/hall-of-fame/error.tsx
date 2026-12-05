"use client";

export default function HallOfFameError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="hall-of-fame-page">
      <section className="hall-of-fame-state" role="alert">
        <p className="page-eyebrow">ARCHIVE / HALL OF FAME</p>
        <h1>The collection could not be opened.</h1>
        <p>Please try again. No post or reaction was changed.</p>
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

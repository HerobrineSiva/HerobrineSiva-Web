export type ProfileOverviewProps = {
  biography?: string;
  learningDirection?: string;
};

export function ProfileOverview({
  biography = "",
  learningDirection = "",
}: ProfileOverviewProps) {
  const hasBio = biography.trim().length > 0;
  const hasLearning = learningDirection.trim().length > 0;

  return (
    <section
      className="profile-section profile-overview"
      aria-labelledby="profile-overview-title"
    >
      <header className="profile-section__heading">
        <p className="page-eyebrow">01 / OVERVIEW</p>
        <h2 className="profile-section__title" id="profile-overview-title">
          A record in progress
        </h2>
      </header>
      <div className="profile-overview__fields">
        <div>
          <h3 className="profile-field__title">About</h3>
          <p className={hasBio ? "profile-overview__body" : "profile-placeholder"}>
            {hasBio
              ? biography
              : "Personal introduction has not been documented yet."}
          </p>
        </div>
        <div>
          <h3 className="profile-field__title">Current learning direction</h3>
          <p
            className={
              hasLearning ? "profile-overview__body" : "profile-placeholder"
            }
          >
            {hasLearning
              ? learningDirection
              : "Learning priorities have not been documented yet."}
          </p>
        </div>
      </div>
    </section>
  );
}

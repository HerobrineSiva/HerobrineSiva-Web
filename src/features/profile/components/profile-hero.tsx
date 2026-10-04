export function ProfileHero() {
  return (
    <section className="profile-hero" aria-labelledby="profile-title">
      <div className="profile-hero__copy">
        <p className="page-eyebrow">PROFILE / PERSONAL ARCHIVE</p>
        <h1 className="profile-hero__title" id="profile-title">
          HerobrineSiva
        </h1>
        <p className="profile-hero__statement">
          Student and developer, documenting the journey as it takes shape.
        </p>
      </div>
      <div className="profile-hero__sigil" aria-hidden="true">
        <span>H</span>
        <span>S</span>
      </div>
    </section>
  );
}
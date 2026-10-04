import { profileSkillGroups } from "@/features/profile/profile-data";

export function ProfileSkills() {
  return (
    <section
      className="profile-section profile-skills"
      aria-labelledby="profile-skills-title"
    >
      <header className="profile-section__heading">
        <p className="page-eyebrow">03 / TECHNOLOGY</p>
        <h2 className="profile-section__title" id="profile-skills-title">
          Skills in progress
        </h2>
      </header>
      <dl className="profile-skills__list">
        {profileSkillGroups.map(({ stage, technologies, note }) => (
          <div className="profile-skills__row" key={stage}>
            <dt>{stage}</dt>
            <dd>
              {technologies.length > 0 ? technologies.join(" · ") : note}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
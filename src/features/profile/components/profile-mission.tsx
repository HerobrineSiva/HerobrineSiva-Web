import { Fragment } from "react";

export type ProfileMissionProps = {
  missionStatement?: string;
};

const DEFAULT_MISSION =
  "DOCUMENT THE PAST.\nPROVE THE PRESENT.\nBUILD THE FUTURE.";

export function ProfileMission({
  missionStatement = DEFAULT_MISSION,
}: ProfileMissionProps) {
  const lines = (missionStatement.trim() || DEFAULT_MISSION)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <section className="profile-mission" aria-labelledby="profile-mission-title">
      <p className="page-eyebrow">PERSONAL PHILOSOPHY</p>
      <h2 id="profile-mission-title">
        {lines.map((line, index) => (
          <Fragment key={`${index}-${line}`}>
            {index > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </h2>
    </section>
  );
}

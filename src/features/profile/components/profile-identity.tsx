import { Surface } from "@/components/ui/surface";
import { ownerProfileIdentity } from "@/features/profile/identity";

export type ProfileIdentityProps = {
  displayName?: string;
  officialName?: string;
  professionalTitle?: string;
  location?: string;
};

export function ProfileIdentity({
  displayName = ownerProfileIdentity.displayName,
  officialName = "Sivasakthi Rajan S",
  professionalTitle = "Student / Developer",
  location = "",
}: ProfileIdentityProps) {
  return (
    <section
      className="profile-section profile-identity"
      aria-labelledby="profile-identity-title"
    >
      <header className="profile-section__heading">
        <p className="page-eyebrow">02 / IDENTITY</p>
        <h2 className="profile-section__title" id="profile-identity-title">
          Identity record
        </h2>
      </header>
      <Surface className="profile-identity__surface">
        <dl className="profile-identity__list">
          <div>
            <dt>Public identity</dt>
            <dd>{displayName}</dd>
          </div>
          {officialName.trim().length > 0 && (
            <div>
              <dt>Official name</dt>
              <dd>{officialName}</dd>
            </div>
          )}
          {professionalTitle.trim().length > 0 && (
            <div>
              <dt>Identity</dt>
              <dd>{professionalTitle}</dd>
            </div>
          )}
          {location.trim().length > 0 && (
            <div>
              <dt>Location</dt>
              <dd>{location}</dd>
            </div>
          )}
        </dl>
      </Surface>
    </section>
  );
}

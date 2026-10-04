import { Surface } from "@/components/ui/surface";

export function ProfileIdentity() {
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
            <dd>HerobrineSiva</dd>
          </div>
          <div>
            <dt>Official name</dt>
            <dd>Sivasakthi Rajan S</dd>
          </div>
          <div>
            <dt>Identity</dt>
            <dd>Student / Developer</dd>
          </div>
        </dl>
      </Surface>
    </section>
  );
}
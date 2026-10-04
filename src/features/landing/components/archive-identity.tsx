import Image from "next/image";
import Link from "next/link";

export function ArchiveIdentity() {
  return (
    <section
      className="archive-shell landing-hero"
      aria-labelledby="archive-title"
    >
      <div className="page-container">
        <div className="archive-home">
          <div className="archive-identity">
            <div className="archive-identity__mark" aria-hidden="true" />
            <p className="page-eyebrow landing-hero__eyebrow">
              PERSONAL DIGITAL ARCHIVE
            </p>
            <h1 className="archive-identity__title" id="archive-title">
              HerobrineSiva
            </h1>
            <p className="archive-identity__tagline">
              THE JOURNEY OF BECOMING LEGENDARY
            </p>
            <p className="landing-hero__statement">
              First-year B.E. CSE student building skills, projects, and a
              long-term developer journey.
            </p>
            <div className="landing-hero__actions">
              <Link className="archive-cta archive-cta--primary" href="/profile">
                Explore the profile
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                className="archive-cta archive-cta--secondary"
                href="#journey-preview"
              >
                Follow the journey
              </Link>
            </div>
            <div className="archive-identity__divider" aria-hidden="true" />
            <p className="archive-identity__credo">
              DOCUMENT THE PAST.
              <br />
              <span>PROVE THE PRESENT.</span>
              <br />
              BUILD THE FUTURE.
            </p>
          </div>
          <div className="landing-hero__visual">
            <Image
              className="archive-home__logo"
              src="/Firefly_RemoveBackground.png"
              alt="HerobrineSiva logo"
              width={231}
              height={153}
              loading="eager"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
import Image from "next/image";

export function ArchiveIdentity() {
  return (
    <main className="archive-shell">
      <div className="page-container">
        <div className="archive-home">
          <section className="archive-identity" aria-labelledby="archive-title">
            <div className="archive-identity__mark" aria-hidden="true" />
            <h1 className="archive-identity__title" id="archive-title">
              HerobrineSiva
            </h1>
            <p className="archive-identity__tagline">
              THE JOURNEY OF BECOMING LEGENDARY
            </p>
            <div className="archive-identity__divider" aria-hidden="true" />
            <p className="archive-identity__credo">
              DOCUMENT THE PAST.
              <br />
              <span>PROVE THE PRESENT.</span>
              <br />
              BUILD THE FUTURE.
            </p>
          </section>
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
    </main>
  );
}
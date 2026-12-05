import type {
  PublicSocialLink,
  PublicSocialLinksResult,
} from "@/features/profile/server/public-social-links";

function normalizedPlatform(platform: string) {
  return platform.toLowerCase().replace(/[\s_-]+/g, "");
}

function platformLabel(platform: string) {
  const normalized = normalizedPlatform(platform);
  if (normalized === "linkedin" || normalized === "linkedin.com") {
    return "LinkedIn";
  }
  if (normalized === "github" || normalized === "github.com") {
    return "GitHub";
  }
  return platform;
}

function SocialIcon({ platform }: { platform: string }) {
  const normalized = normalizedPlatform(platform);

  if (normalized === "linkedin" || normalized === "linkedin.com") {
    return (
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
        <path
          fill="currentColor"
          d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM3.56 9h3.56v11.45H3.56V9Z"
        />
      </svg>
    );
  }

  if (normalized === "github" || normalized === "github.com") {
    return (
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
        <path
          d="m8 6-6 6 6 6M16 6l6 6-6 6m-1-14-6 16"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path
        d="M10 13.5 14 9.5m-6.2 7.2-1.3 1.3a3 3 0 0 1-4.2-4.2l4-4a3 3 0 0 1 4.2 0m3.3-3.3 1.3-1.3a3 3 0 0 1 4.2 4.2l-4 4a3 3 0 0 1-4.2 0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function SocialLinkCard({ link }: { link: PublicSocialLink }) {
  const platform = platformLabel(link.platform);

  return (
    <li>
      <article className="profile-social-links__card archive-surface">
        <span className="profile-social-links__icon">
          <SocialIcon platform={link.platform} />
        </span>
        <span className="profile-social-links__copy">
          <span className="profile-social-links__platform">{platform}</span>
          <span className="profile-social-links__title">{link.label}</span>
          <a
            className="profile-social-links__destination"
            href={link.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            Click here ↗
          </a>
        </span>
      </article>
    </li>
  );
}

export function ProfileSocialLinks({
  result,
}: {
  result: PublicSocialLinksResult;
}) {
  return (
    <section
      aria-labelledby="profile-social-links-title"
      className="profile-section profile-social-links"
    >
      <header className="profile-section__heading">
        <p className="page-eyebrow">04 / CONNECT</p>
        <h2 className="profile-section__title" id="profile-social-links-title">
          Social links
        </h2>
      </header>
      {result.status !== "ready" ? (
        <p className="profile-social-links__message" role="status">
          Social links are temporarily unavailable.
        </p>
      ) : result.links.length === 0 ? (
        <p className="profile-social-links__message" role="status">
          No public social links have been added yet.
        </p>
      ) : (
        <ul className="profile-social-links__grid">
          {result.links.map((link) => (
            <SocialLinkCard key={link.id} link={link} />
          ))}
        </ul>
      )}
    </section>
  );
}

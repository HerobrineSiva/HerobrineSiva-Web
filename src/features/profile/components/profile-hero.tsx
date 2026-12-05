import type { CSSProperties } from "react";
import { ownerProfileIdentity } from "@/features/profile/identity";
import type {
  ProfileAlignment,
  ProfileAvatarCrop,
  ProfileAvatarPlacement,
  ProfileAvatarShape,
  ProfileAvatarSize,
  ProfileNamePlacement,
} from "@/features/identity/config";

export type ProfileHeroProps = {
  displayName?: string;
  shortIntroduction?: string;
  avatarUrl?: string | null;
  avatarAltText?: string;
  avatarCrop?: ProfileAvatarCrop;
  avatarShape?: ProfileAvatarShape;
  avatarSize?: ProfileAvatarSize;
  avatarPlacement?: ProfileAvatarPlacement;
  namePlacement?: ProfileNamePlacement;
  alignment?: ProfileAlignment;
};

const AVATAR_SIZE_REM: Record<ProfileAvatarSize, string> = {
  sm: "7.5rem",
  md: "10rem",
  lg: "12.5rem",
  xl: "15rem",
};

const AVATAR_RADIUS: Record<ProfileAvatarShape, string> = {
  circle: "50%",
  rounded: "1.25rem",
  square: "0.2rem",
};

function initialsFromName(name: string): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return [words[0]![0]!.toUpperCase(), words[1]![0]!.toUpperCase()];
  }
  const clean = name.replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length >= 2) {
    return [clean[0]!.toUpperCase(), clean[1]!.toUpperCase()];
  }
  return ["H", "S"];
}

export function ProfileHero({
  displayName = ownerProfileIdentity.displayName,
  shortIntroduction = "Student and developer, documenting the journey as it takes shape.",
  avatarUrl = null,
  avatarAltText = "Profile portrait",
  avatarCrop = { focalX: 50, focalY: 50, zoom: 1 },
  avatarShape = "circle",
  avatarSize = "md",
  avatarPlacement = "right",
  namePlacement = "above-intro",
  alignment = "left",
}: ProfileHeroProps) {
  const [firstInitial, secondInitial] = initialsFromName(displayName);
  const showVisual = avatarPlacement !== "hidden";
  const heroStyle = {
    "--profile-avatar-size": AVATAR_SIZE_REM[avatarSize],
    "--profile-avatar-radius": AVATAR_RADIUS[avatarShape],
    textAlign: alignment,
  } as CSSProperties;

  const avatarStyle: CSSProperties = {
    objectPosition: `${avatarCrop.focalX}% ${avatarCrop.focalY}%`,
    transform: `scale(${avatarCrop.zoom})`,
  };

  return (
    <section
      className={`profile-hero profile-hero--avatar-${avatarPlacement} profile-hero--align-${alignment}`}
      aria-labelledby="profile-title"
      style={heroStyle}
    >
      <div className="profile-hero__copy">
        <p className="page-eyebrow">PROFILE / PERSONAL ARCHIVE</p>
        {namePlacement === "above-intro" ? (
          <>
            <h1 className="profile-hero__title" id="profile-title">
              {displayName}
            </h1>
            {shortIntroduction && (
              <p className="profile-hero__statement">{shortIntroduction}</p>
            )}
          </>
        ) : (
          <>
            {shortIntroduction && (
              <p className="profile-hero__statement profile-hero__statement--above">
                {shortIntroduction}
              </p>
            )}
            <h1 className="profile-hero__title" id="profile-title">
              {displayName}
            </h1>
          </>
        )}
      </div>

      {showVisual && (
        avatarUrl ? (
          <div className="profile-hero__avatar-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={avatarAltText || `${displayName} portrait`}
              className="profile-hero__avatar-image"
              src={avatarUrl}
              style={avatarStyle}
            />
          </div>
        ) : (
          <div className="profile-hero__sigil" aria-hidden="true">
            <span>{firstInitial}</span>
            <span>{secondInitial}</span>
          </div>
        )
      )}
    </section>
  );
}

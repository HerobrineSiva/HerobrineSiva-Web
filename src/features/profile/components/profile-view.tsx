import type { CSSProperties } from "react";
import { PageContainer } from "@/components/site-shell/page-container";
import { ProfileHero } from "@/features/profile/components/profile-hero";
import { ProfileIdentity } from "@/features/profile/components/profile-identity";
import { ProfileMission } from "@/features/profile/components/profile-mission";
import { ProfileOverview } from "@/features/profile/components/profile-overview";
import { ProfileSkills } from "@/features/profile/components/profile-skills";
import { ProfileSocialLinks } from "@/features/profile/components/profile-social-links";
import type { PublicSocialLinksResult } from "@/features/profile/server/public-social-links";
import {
  profileFontStacks,
  type ProfileBorderStyle,
  type ProfileSectionId,
  type ProfileSectionLayout,
  type ProfileShadowPreset,
  type ProfileStudioConfig,
} from "@/features/identity/config";

export type ProfileViewProps = {
  config: ProfileStudioConfig;
  avatarUrl: string | null;
  socialLinks: PublicSocialLinksResult;
  viewport?: "responsive" | "desktop" | "mobile";
  selectedSectionId?: ProfileSectionId | null;
  onSelectSection?: (id: ProfileSectionId) => void;
};

const BORDER_VALUE: Record<ProfileBorderStyle, string> = {
  none: "transparent",
  subtle: "rgb(241 240 232 / 12%)",
  gold: "rgb(181 155 98 / 45%)",
  strong: "rgb(241 240 232 / 30%)",
};

const SHADOW_VALUE: Record<ProfileShadowPreset, string> = {
  none: "none",
  subtle: "0 8px 24px rgb(0 0 0 / 28%)",
  elevated: "0 18px 42px rgb(0 0 0 / 48%)",
  glow: "0 0 2.5rem rgb(53 93 70 / 22%), 0 12px 28px rgb(0 0 0 / 40%)",
};

function resolveBackground(config: ProfileStudioConfig): string {
  const { appearance } = config;
  if (appearance.backgroundMode === "solid") {
    return appearance.backgroundColor;
  }
  if (appearance.backgroundMode === "gradient") {
    return `linear-gradient(${appearance.gradientAngle}deg, ${appearance.gradientFrom}, ${appearance.gradientTo})`;
  }
  return "radial-gradient(ellipse at 13% 15%, rgb(53 93 70 / 16%), transparent 42%), radial-gradient(ellipse at 88% 84%, rgb(73 56 91 / 16%), transparent 44%), var(--archive-void)";
}

function buildSectionMap(
  sections: readonly ProfileSectionLayout[],
): Map<ProfileSectionId, { layout: ProfileSectionLayout; order: number }> {
  const map = new Map<
    ProfileSectionId,
    { layout: ProfileSectionLayout; order: number }
  >();
  sections.forEach((section, index) => {
    map.set(section.id, { layout: section, order: index + 1 });
  });
  return map;
}

export function ProfileView({
  config,
  avatarUrl,
  socialLinks,
  viewport = "responsive",
  selectedSectionId = null,
  onSelectSection,
}: ProfileViewProps) {
  const { identity, typography, appearance, layout } = config;
  const desktopMap = buildSectionMap(layout.desktop.sections);
  const mobileMap = buildSectionMap(layout.mobile.sections);

  const rootStyle = {
    "--profile-font-family": profileFontStacks[typography.fontFamily],
    "--profile-heading-size": `${typography.headingSizePx}px`,
    "--profile-body-size": `${typography.bodySizePx}px`,
    "--profile-font-weight": String(typography.fontWeight),
    "--profile-text-align": typography.textAlign,
    "--profile-ink": typography.textColor,
    "--profile-muted": typography.mutedColor,
    "--profile-accent": typography.accentColor,
    "--profile-line-height": String(typography.lineHeight),
    "--profile-letter-spacing": `${typography.letterSpacingEm}em`,
    "--profile-surface": appearance.surfaceColor,
    "--profile-border-color": BORDER_VALUE[appearance.borderStyle],
    "--profile-radius": `${appearance.borderRadiusPx}px`,
    "--profile-shadow": SHADOW_VALUE[appearance.shadowPreset],
    "--profile-section-gap": `${appearance.sectionGapPx}px`,
    "--profile-content-padding": `${appearance.contentPaddingPx}px`,
    background: resolveBackground(config),
    color: typography.textColor,
    fontFamily: profileFontStacks[typography.fontFamily],
    fontSize: `${typography.bodySizePx}px`,
    lineHeight: typography.lineHeight,
    letterSpacing: `${typography.letterSpacingEm}em`,
    textAlign: typography.textAlign,
  } as CSSProperties;

  const sectionOrderSource =
    viewport === "mobile" ? layout.mobile.sections : layout.desktop.sections;

  return (
    <div
      className={`profile-page profile-studio-canvas profile-studio-canvas--${viewport}`}
      data-viewport={viewport}
      style={rootStyle}
    >
      <PageContainer>
        <div className="profile-sections-flow">
          {sectionOrderSource.map((section) => {
            const desktopEntry = desktopMap.get(section.id);
            const mobileEntry = mobileMap.get(section.id);
            const desktopLayout = desktopEntry?.layout ?? section;
            const mobileLayout = mobileEntry?.layout ?? section;

            const activeLayout =
              viewport === "mobile" ? mobileLayout : desktopLayout;
            const isHiddenInFixedViewport =
              viewport !== "responsive" && !activeLayout.visible;
            if (isHiddenInFixedViewport) {
              return null;
            }

            const wrapperStyle = {
              "--section-order-desktop": String(desktopEntry?.order ?? 1),
              "--section-order-mobile": String(mobileEntry?.order ?? 1),
              "--section-display-desktop": desktopLayout.visible ? "block" : "none",
              "--section-display-mobile": mobileLayout.visible ? "block" : "none",
              "--section-span-desktop":
                desktopLayout.columnSpan === "half" ? "span 1" : "1 / -1",
              "--section-align-desktop": desktopLayout.alignment,
              "--section-align-mobile": mobileLayout.alignment,
              "--section-spacing": `${activeLayout.spacingPx}px`,
              "--section-max-width": `${activeLayout.maxWidthPct}%`,
            } as CSSProperties;

            const isSelected = selectedSectionId === section.id;
            const interactiveProps = onSelectSection
              ? {
                  onClick: () => onSelectSection(section.id),
                  "data-studio-section": section.id,
                  "data-studio-selected": isSelected ? "true" : "false",
                }
              : {};

            return (
              <div
                className={`profile-flow-slot${
                  activeLayout.columnSpan === "half" && viewport !== "mobile"
                    ? " profile-flow-slot--half"
                    : " profile-flow-slot--full"
                }${isSelected ? " is-studio-selected" : ""}`}
                key={section.id}
                style={wrapperStyle}
                {...interactiveProps}
              >
                {section.id === "hero" && (
                  <ProfileHero
                    alignment={activeLayout.alignment}
                    avatarAltText={identity.avatarAltText}
                    avatarCrop={identity.avatarCrop}
                    avatarPlacement={appearance.avatarPlacement}
                    avatarShape={appearance.avatarShape}
                    avatarSize={appearance.avatarSize}
                    avatarUrl={avatarUrl}
                    displayName={identity.displayName}
                    namePlacement={appearance.namePlacement}
                    shortIntroduction={identity.shortIntroduction}
                  />
                )}
                {section.id === "overview" && (
                  <ProfileOverview
                    biography={identity.biography}
                    learningDirection={identity.learningDirection}
                  />
                )}
                {section.id === "identity" && (
                  <ProfileIdentity
                    displayName={identity.displayName}
                    location={identity.location}
                    officialName={identity.officialName}
                    professionalTitle={identity.professionalTitle}
                  />
                )}
                {section.id === "skills" && <ProfileSkills />}
                {section.id === "socials" && (
                  <ProfileSocialLinks result={socialLinks} />
                )}
                {section.id === "mission" && (
                  <ProfileMission missionStatement={identity.missionStatement} />
                )}
              </div>
            );
          })}
        </div>
      </PageContainer>
    </div>
  );
}

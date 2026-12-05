import { ownerProfileIdentity } from "@/features/profile/identity";

export const profileSectionIds = [
  "hero",
  "overview",
  "identity",
  "skills",
  "socials",
  "mission",
] as const;

export type ProfileSectionId = (typeof profileSectionIds)[number];

export const profileSectionLabels: Record<ProfileSectionId, string> = {
  hero: "Hero & Portrait",
  overview: "Overview & Biography",
  identity: "Identity Record",
  skills: "Skills in Progress",
  socials: "Social Links",
  mission: "Personal Philosophy",
};

export const profileFontFamilies = ["serif", "sans", "editorial", "mono"] as const;
export type ProfileFontFamily = (typeof profileFontFamilies)[number];

export const profileFontStacks: Record<ProfileFontFamily, string> = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'Aptos, "Segoe UI", sans-serif',
  editorial: '"Palatino Linotype", "Book Antiqua", Georgia, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

export const profileFontWeights = [400, 500, 600, 700] as const;
export type ProfileFontWeight = (typeof profileFontWeights)[number];

export const profileAlignments = ["left", "center", "right"] as const;
export type ProfileAlignment = (typeof profileAlignments)[number];

export const profileBackgroundModes = ["archive-void", "solid", "gradient"] as const;
export type ProfileBackgroundMode = (typeof profileBackgroundModes)[number];

export const profileBorderStyles = ["subtle", "gold", "strong", "none"] as const;
export type ProfileBorderStyle = (typeof profileBorderStyles)[number];

export const profileShadowPresets = ["none", "subtle", "elevated", "glow"] as const;
export type ProfileShadowPreset = (typeof profileShadowPresets)[number];

export const profileAvatarShapes = ["circle", "rounded", "square"] as const;
export type ProfileAvatarShape = (typeof profileAvatarShapes)[number];

export const profileAvatarSizes = ["sm", "md", "lg", "xl"] as const;
export type ProfileAvatarSize = (typeof profileAvatarSizes)[number];

export const profileAvatarPlacements = ["right", "left", "top", "hidden"] as const;
export type ProfileAvatarPlacement = (typeof profileAvatarPlacements)[number];

export const profileNamePlacements = ["above-intro", "below-intro"] as const;
export type ProfileNamePlacement = (typeof profileNamePlacements)[number];

export const profileColumnSpans = ["full", "half"] as const;
export type ProfileColumnSpan = (typeof profileColumnSpans)[number];

export type ProfileAvatarCrop = {
  focalX: number;
  focalY: number;
  zoom: number;
};

export type ProfileIdentityContent = {
  displayName: string;
  officialName: string;
  professionalTitle: string;
  shortIntroduction: string;
  biography: string;
  learningDirection: string;
  location: string;
  missionStatement: string;
  avatarAltText: string;
  avatarCrop: ProfileAvatarCrop;
};

export type ProfileTypographySettings = {
  fontFamily: ProfileFontFamily;
  headingSizePx: number;
  bodySizePx: number;
  fontWeight: ProfileFontWeight;
  textAlign: ProfileAlignment;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  lineHeight: number;
  letterSpacingEm: number;
};

export type ProfileAppearanceSettings = {
  backgroundMode: ProfileBackgroundMode;
  backgroundColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  surfaceColor: string;
  borderStyle: ProfileBorderStyle;
  borderRadiusPx: number;
  shadowPreset: ProfileShadowPreset;
  sectionGapPx: number;
  contentPaddingPx: number;
  avatarShape: ProfileAvatarShape;
  avatarSize: ProfileAvatarSize;
  avatarPlacement: ProfileAvatarPlacement;
  namePlacement: ProfileNamePlacement;
};

export type ProfileSectionLayout = {
  id: ProfileSectionId;
  visible: boolean;
  columnSpan: ProfileColumnSpan;
  alignment: ProfileAlignment;
  spacingPx: number;
  maxWidthPct: number;
};

export type ProfileViewportLayout = {
  sections: ProfileSectionLayout[];
};

export type ProfileStudioConfig = {
  version: 1;
  identity: ProfileIdentityContent;
  typography: ProfileTypographySettings;
  appearance: ProfileAppearanceSettings;
  layout: {
    desktop: ProfileViewportLayout;
    mobile: ProfileViewportLayout;
  };
};

export const ARCHIVE_COLOR_PRESETS = [
  { label: "Archive Void", value: "#080a09" },
  { label: "Archive Surface", value: "#111713" },
  { label: "Forest Deep", value: "#16261d" },
  { label: "Violet Dusk", value: "#201729" },
  { label: "Archive Ink", value: "#f1f0e8" },
  { label: "Archive Muted", value: "#a1a79f" },
  { label: "Archive Gold", value: "#b59b62" },
  { label: "Archive Green", value: "#355d46" },
] as const;

export function createDefaultSectionLayout(
  id: ProfileSectionId,
  viewport: "desktop" | "mobile",
): ProfileSectionLayout {
  const desktopHalf = id === "identity" || id === "skills";
  return {
    id,
    visible: true,
    columnSpan: viewport === "desktop" && desktopHalf ? "half" : "full",
    alignment: id === "mission" ? "center" : "left",
    spacingPx: 0,
    maxWidthPct: 100,
  };
}

export function createDefaultProfileStudioConfig(
  overrides?: Partial<Pick<ProfileIdentityContent, "displayName" | "biography">>,
): ProfileStudioConfig {
  const displayName =
    overrides?.displayName && overrides.displayName.trim().length > 0
      ? overrides.displayName.trim()
      : ownerProfileIdentity.displayName;
  const biography =
    typeof overrides?.biography === "string" ? overrides.biography.trim() : "";

  return {
    version: 1,
    identity: {
      displayName,
      officialName: "Sivasakthi Rajan S",
      professionalTitle: "Student / Developer",
      shortIntroduction:
        "Student and developer, documenting the journey as it takes shape.",
      biography,
      learningDirection: "",
      location: "",
      missionStatement:
        "DOCUMENT THE PAST.\nPROVE THE PRESENT.\nBUILD THE FUTURE.",
      avatarAltText: "Profile portrait",
      avatarCrop: {
        focalX: 50,
        focalY: 50,
        zoom: 1,
      },
    },
    typography: {
      fontFamily: "serif",
      headingSizePx: 72,
      bodySizePx: 16,
      fontWeight: 500,
      textAlign: "left",
      textColor: "#f1f0e8",
      mutedColor: "#a1a79f",
      accentColor: "#b59b62",
      lineHeight: 1.65,
      letterSpacingEm: 0,
    },
    appearance: {
      backgroundMode: "archive-void",
      backgroundColor: "#080a09",
      gradientFrom: "#0e1913",
      gradientTo: "#181220",
      gradientAngle: 135,
      surfaceColor: "#111713",
      borderStyle: "subtle",
      borderRadiusPx: 0,
      shadowPreset: "subtle",
      sectionGapPx: 48,
      contentPaddingPx: 40,
      avatarShape: "circle",
      avatarSize: "md",
      avatarPlacement: "right",
      namePlacement: "above-intro",
    },
    layout: {
      desktop: {
        sections: profileSectionIds.map((id) =>
          createDefaultSectionLayout(id, "desktop"),
        ),
      },
      mobile: {
        sections: profileSectionIds.map((id) =>
          createDefaultSectionLayout(id, "mobile"),
        ),
      },
    },
  };
}

export const DEFAULT_PROFILE_STUDIO_CONFIG: ProfileStudioConfig =
  createDefaultProfileStudioConfig();

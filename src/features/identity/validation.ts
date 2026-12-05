import {
  createDefaultProfileStudioConfig,
  createDefaultSectionLayout,
  profileAlignments,
  profileAvatarPlacements,
  profileAvatarShapes,
  profileAvatarSizes,
  profileBackgroundModes,
  profileBorderStyles,
  profileColumnSpans,
  profileFontFamilies,
  profileFontWeights,
  profileNamePlacements,
  profileSectionIds,
  profileShadowPresets,
  type ProfileSectionId,
  type ProfileSectionLayout,
  type ProfileStudioConfig,
} from "@/features/identity/config";

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export type ProfileStudioValidationResult =
  | { success: true; config: ProfileStudioConfig }
  | { success: false; error: string; fieldErrors: Record<string, string> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeText(value: unknown, maxLength: number, multiline = false): string {
  if (typeof value !== "string") return "";
  const cleaned = value.replace(CONTROL_CHARS_PATTERN, "");
  const normalized = multiline
    ? cleaned.replace(/\r\n/g, "\n").trim()
    : cleaned.replace(/\s+/g, " ").trim();
  return normalized.slice(0, maxLength);
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  decimals = 0,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  if (decimals === 0) return Math.round(clamped);
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function pickEnum<T extends string | number>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().toLowerCase();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

function sanitizeSections(
  rawSections: unknown,
  viewport: "desktop" | "mobile",
): ProfileSectionLayout[] {
  const seen = new Set<ProfileSectionId>();
  const result: ProfileSectionLayout[] = [];

  if (Array.isArray(rawSections)) {
    for (const item of rawSections) {
      if (!isRecord(item)) continue;
      const id = item.id;
      if (
        typeof id !== "string" ||
        !profileSectionIds.includes(id as ProfileSectionId) ||
        seen.has(id as ProfileSectionId)
      ) {
        continue;
      }

      const sectionId = id as ProfileSectionId;
      seen.add(sectionId);
      const defaults = createDefaultSectionLayout(sectionId, viewport);

      result.push({
        id: sectionId,
        visible: typeof item.visible === "boolean" ? item.visible : defaults.visible,
        columnSpan:
          viewport === "mobile"
            ? "full"
            : pickEnum(item.columnSpan, profileColumnSpans, defaults.columnSpan),
        alignment: pickEnum(item.alignment, profileAlignments, defaults.alignment),
        spacingPx: clampNumber(item.spacingPx, 0, 48, defaults.spacingPx, 0),
        maxWidthPct: clampNumber(item.maxWidthPct, 50, 100, defaults.maxWidthPct, 0),
      });
    }
  }

  for (const id of profileSectionIds) {
    if (!seen.has(id)) {
      result.push(createDefaultSectionLayout(id, viewport));
    }
  }

  return result;
}

/**
 * Safely parses any stored or fallback studio JSON into a bounded ProfileStudioConfig.
 * Never allows arbitrary CSS strings, HTML, scripts, or out-of-range dimensions.
 */
export function parseProfileStudioConfig(
  raw: unknown,
  fallbackOverrides?: { displayName?: string; biography?: string },
): ProfileStudioConfig {
  const defaults = createDefaultProfileStudioConfig(fallbackOverrides);
  if (!isRecord(raw)) return defaults;

  const rawIdentity = isRecord(raw.identity) ? raw.identity : {};
  const rawCrop = isRecord(rawIdentity.avatarCrop) ? rawIdentity.avatarCrop : {};
  const rawTypography = isRecord(raw.typography) ? raw.typography : {};
  const rawAppearance = isRecord(raw.appearance) ? raw.appearance : {};
  const rawLayout = isRecord(raw.layout) ? raw.layout : {};
  const rawDesktop = isRecord(rawLayout.desktop) ? rawLayout.desktop : {};
  const rawMobile = isRecord(rawLayout.mobile) ? rawLayout.mobile : {};

  const parsedDisplayName = sanitizeText(rawIdentity.displayName, 80);

  return {
    version: 1,
    identity: {
      displayName: parsedDisplayName || defaults.identity.displayName,
      officialName: sanitizeText(
        rawIdentity.officialName ?? defaults.identity.officialName,
        120,
      ),
      professionalTitle: sanitizeText(
        rawIdentity.professionalTitle ?? defaults.identity.professionalTitle,
        120,
      ),
      shortIntroduction: sanitizeText(
        rawIdentity.shortIntroduction ?? defaults.identity.shortIntroduction,
        280,
      ),
      biography: sanitizeText(
        rawIdentity.biography ?? defaults.identity.biography,
        2000,
        true,
      ),
      learningDirection: sanitizeText(
        rawIdentity.learningDirection ?? defaults.identity.learningDirection,
        500,
        true,
      ),
      location: sanitizeText(
        rawIdentity.location ?? defaults.identity.location,
        120,
      ),
      missionStatement: sanitizeText(
        rawIdentity.missionStatement ?? defaults.identity.missionStatement,
        320,
        true,
      ),
      avatarAltText:
        sanitizeText(rawIdentity.avatarAltText, 200) || defaults.identity.avatarAltText,
      avatarCrop: {
        focalX: clampNumber(rawCrop.focalX, 0, 100, defaults.identity.avatarCrop.focalX),
        focalY: clampNumber(rawCrop.focalY, 0, 100, defaults.identity.avatarCrop.focalY),
        zoom: clampNumber(rawCrop.zoom, 1, 2.2, defaults.identity.avatarCrop.zoom, 2),
      },
    },
    typography: {
      fontFamily: pickEnum(
        rawTypography.fontFamily,
        profileFontFamilies,
        defaults.typography.fontFamily,
      ),
      headingSizePx: clampNumber(
        rawTypography.headingSizePx,
        40,
        84,
        defaults.typography.headingSizePx,
      ),
      bodySizePx: clampNumber(
        rawTypography.bodySizePx,
        13,
        20,
        defaults.typography.bodySizePx,
      ),
      fontWeight: pickEnum(
        rawTypography.fontWeight,
        profileFontWeights,
        defaults.typography.fontWeight,
      ),
      textAlign: pickEnum(
        rawTypography.textAlign,
        profileAlignments,
        defaults.typography.textAlign,
      ),
      textColor: sanitizeHexColor(
        rawTypography.textColor,
        defaults.typography.textColor,
      ),
      mutedColor: sanitizeHexColor(
        rawTypography.mutedColor,
        defaults.typography.mutedColor,
      ),
      accentColor: sanitizeHexColor(
        rawTypography.accentColor,
        defaults.typography.accentColor,
      ),
      lineHeight: clampNumber(
        rawTypography.lineHeight,
        1.2,
        2.0,
        defaults.typography.lineHeight,
        2,
      ),
      letterSpacingEm: clampNumber(
        rawTypography.letterSpacingEm,
        -0.03,
        0.16,
        defaults.typography.letterSpacingEm,
        2,
      ),
    },
    appearance: {
      backgroundMode: pickEnum(
        rawAppearance.backgroundMode,
        profileBackgroundModes,
        defaults.appearance.backgroundMode,
      ),
      backgroundColor: sanitizeHexColor(
        rawAppearance.backgroundColor,
        defaults.appearance.backgroundColor,
      ),
      gradientFrom: sanitizeHexColor(
        rawAppearance.gradientFrom,
        defaults.appearance.gradientFrom,
      ),
      gradientTo: sanitizeHexColor(
        rawAppearance.gradientTo,
        defaults.appearance.gradientTo,
      ),
      gradientAngle: clampNumber(
        rawAppearance.gradientAngle,
        0,
        360,
        defaults.appearance.gradientAngle,
      ),
      surfaceColor: sanitizeHexColor(
        rawAppearance.surfaceColor,
        defaults.appearance.surfaceColor,
      ),
      borderStyle: pickEnum(
        rawAppearance.borderStyle,
        profileBorderStyles,
        defaults.appearance.borderStyle,
      ),
      borderRadiusPx: clampNumber(
        rawAppearance.borderRadiusPx,
        0,
        28,
        defaults.appearance.borderRadiusPx,
      ),
      shadowPreset: pickEnum(
        rawAppearance.shadowPreset,
        profileShadowPresets,
        defaults.appearance.shadowPreset,
      ),
      sectionGapPx: clampNumber(
        rawAppearance.sectionGapPx,
        16,
        72,
        defaults.appearance.sectionGapPx,
      ),
      contentPaddingPx: clampNumber(
        rawAppearance.contentPaddingPx,
        16,
        64,
        defaults.appearance.contentPaddingPx,
      ),
      avatarShape: pickEnum(
        rawAppearance.avatarShape,
        profileAvatarShapes,
        defaults.appearance.avatarShape,
      ),
      avatarSize: pickEnum(
        rawAppearance.avatarSize,
        profileAvatarSizes,
        defaults.appearance.avatarSize,
      ),
      avatarPlacement: pickEnum(
        rawAppearance.avatarPlacement,
        profileAvatarPlacements,
        defaults.appearance.avatarPlacement,
      ),
      namePlacement: pickEnum(
        rawAppearance.namePlacement,
        profileNamePlacements,
        defaults.appearance.namePlacement,
      ),
    },
    layout: {
      desktop: {
        sections: sanitizeSections(rawDesktop.sections, "desktop"),
      },
      mobile: {
        sections: sanitizeSections(rawMobile.sections, "mobile"),
      },
    },
  };
}

/**
 * Validates an incoming draft configuration submission from the Identity Studio editor.
 * Returns explicit field errors for invalid user-facing fields while enforcing all bounds.
 */
export function validateProfileStudioConfig(
  raw: unknown,
): ProfileStudioValidationResult {
  if (!isRecord(raw)) {
    return {
      success: false,
      error: "Invalid Identity Studio configuration payload.",
      fieldErrors: { root: "Configuration must be an object." },
    };
  }

  const rawIdentity = isRecord(raw.identity) ? raw.identity : {};
  const rawTypography = isRecord(raw.typography) ? raw.typography : {};
  const rawAppearance = isRecord(raw.appearance) ? raw.appearance : {};
  const fieldErrors: Record<string, string> = {};

  const displayName = sanitizeText(rawIdentity.displayName, 200);
  if (!displayName) {
    fieldErrors.displayName = "Display name is required.";
  } else if (displayName.length > 80) {
    fieldErrors.displayName = "Display name must be 80 characters or fewer.";
  }

  const officialName = sanitizeText(rawIdentity.officialName, 200);
  if (officialName.length > 120) {
    fieldErrors.officialName = "Official name must be 120 characters or fewer.";
  }

  const professionalTitle = sanitizeText(rawIdentity.professionalTitle, 200);
  if (professionalTitle.length > 120) {
    fieldErrors.professionalTitle =
      "Professional title must be 120 characters or fewer.";
  }

  const shortIntroduction = sanitizeText(rawIdentity.shortIntroduction, 400);
  if (shortIntroduction.length > 280) {
    fieldErrors.shortIntroduction =
      "Short introduction must be 280 characters or fewer.";
  }

  const biography = sanitizeText(rawIdentity.biography, 2500, true);
  if (biography.length > 2000) {
    fieldErrors.biography = "Biography must be 2000 characters or fewer.";
  }

  const learningDirection = sanitizeText(rawIdentity.learningDirection, 700, true);
  if (learningDirection.length > 500) {
    fieldErrors.learningDirection =
      "Learning direction must be 500 characters or fewer.";
  }

  const location = sanitizeText(rawIdentity.location, 200);
  if (location.length > 120) {
    fieldErrors.location = "Location must be 120 characters or fewer.";
  }

  const missionStatement = sanitizeText(rawIdentity.missionStatement, 400, true);
  if (missionStatement.length > 320) {
    fieldErrors.missionStatement =
      "Mission statement must be 320 characters or fewer.";
  }

  const colorFields: Array<[string, unknown]> = [
    ["textColor", rawTypography.textColor],
    ["mutedColor", rawTypography.mutedColor],
    ["accentColor", rawTypography.accentColor],
    ["backgroundColor", rawAppearance.backgroundColor],
    ["gradientFrom", rawAppearance.gradientFrom],
    ["gradientTo", rawAppearance.gradientTo],
    ["surfaceColor", rawAppearance.surfaceColor],
  ];

  for (const [key, value] of colorFields) {
    if (value !== undefined && (typeof value !== "string" || !HEX_COLOR_PATTERN.test(value.trim()))) {
      fieldErrors[key] = "Choose a valid 6-digit hex color.";
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      success: false,
      error: "Review the highlighted Identity Studio fields.",
      fieldErrors,
    };
  }

  return {
    success: true,
    config: parseProfileStudioConfig(raw),
  };
}

export function serializeStudioConfigForCompare(
  config: ProfileStudioConfig,
): string {
  return JSON.stringify(parseProfileStudioConfig(config));
}

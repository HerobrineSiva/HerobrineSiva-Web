import { describe, expect, it } from "vitest";
import { createDefaultProfileStudioConfig } from "@/features/identity/config";
import {
  parseProfileStudioConfig,
  validateProfileStudioConfig,
} from "@/features/identity/validation";

describe("Identity Studio config validation and sanitization", () => {
  it("validates a complete studio configuration and preserves valid edits", () => {
    const config = createDefaultProfileStudioConfig();
    config.identity.displayName = "Sivasakthi Rajan S";
    config.identity.biography = "Building a documented engineering archive.";
    config.identity.location = "Chennai, India";
    config.typography.fontFamily = "editorial";
    config.typography.headingSizePx = 64;
    config.appearance.backgroundMode = "gradient";
    config.appearance.gradientFrom = "#102218";
    config.appearance.gradientTo = "#1f1529";

    const result = validateProfileStudioConfig(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.config.identity.displayName).toBe("Sivasakthi Rajan S");
      expect(result.config.identity.location).toBe("Chennai, India");
      expect(result.config.typography.fontFamily).toBe("editorial");
      expect(result.config.appearance.backgroundMode).toBe("gradient");
    }
  });

  it("rejects blank display names and invalid hex colors", () => {
    const config = createDefaultProfileStudioConfig();
    config.identity.displayName = "   ";
    config.typography.accentColor = "javascript:alert(1)";
    config.appearance.surfaceColor = "#123";

    const result = validateProfileStudioConfig(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.displayName).toBeDefined();
      expect(result.fieldErrors.accentColor).toBeDefined();
      expect(result.fieldErrors.surfaceColor).toBeDefined();
    }
  });

  it("clamps out-of-range numeric values and normalizes desktop/mobile layout sections", () => {
    const parsed = parseProfileStudioConfig({
      identity: {
        displayName: "HerobrineSiva\u0000",
        avatarCrop: { focalX: 150, focalY: -20, zoom: 9 },
      },
      typography: {
        fontFamily: "unknown-font",
        headingSizePx: 200,
        bodySizePx: 4,
        lineHeight: 5,
        letterSpacingEm: -1,
      },
      appearance: {
        borderRadiusPx: 99,
        sectionGapPx: 2,
      },
      layout: {
        desktop: {
          sections: [
            { id: "socials", visible: true, columnSpan: "half", alignment: "center", spacingPx: 100, maxWidthPct: 10 },
            { id: "socials", visible: false },
          ],
        },
        mobile: {
          sections: [
            { id: "identity", visible: true, columnSpan: "half", alignment: "right" },
          ],
        },
      },
    });

    expect(parsed.identity.displayName).toBe("HerobrineSiva");
    expect(parsed.identity.avatarCrop).toEqual({ focalX: 100, focalY: 0, zoom: 2.2 });
    expect(parsed.typography.fontFamily).toBe("serif");
    expect(parsed.typography.headingSizePx).toBe(84);
    expect(parsed.typography.bodySizePx).toBe(13);
    expect(parsed.typography.lineHeight).toBe(2);
    expect(parsed.typography.letterSpacingEm).toBe(-0.03);
    expect(parsed.appearance.borderRadiusPx).toBe(28);
    expect(parsed.appearance.sectionGapPx).toBe(16);

    expect(parsed.layout.desktop.sections).toHaveLength(6);
    expect(parsed.layout.desktop.sections[0]).toEqual({
      id: "socials",
      visible: true,
      columnSpan: "half",
      alignment: "center",
      spacingPx: 48,
      maxWidthPct: 50,
    });
    // Mobile forces single-column stacking
    expect(parsed.layout.mobile.sections[0]?.columnSpan).toBe("full");
    expect(parsed.layout.mobile.sections).toHaveLength(6);
  });
});

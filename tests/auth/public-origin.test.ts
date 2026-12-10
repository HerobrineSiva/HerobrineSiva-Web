import { describe, expect, it } from "vitest";
import {
  createOAuthCallbackUrl,
  resolvePublicAppOrigin,
  type PublicOriginEnvironment,
} from "@/features/auth/lib/public-origin";

const developmentEnvironment: PublicOriginEnvironment = {
  nodeEnv: "development",
  siteUrl: "http://0.0.0.0:3000",
};

describe("OAuth callback origins", () => {
  it("uses localhost instead of the unspecified bind address", () => {
    const callbackUrl = new URL(
      createOAuthCallbackUrl(
        "/admin",
        "http://0.0.0.0:3000",
        developmentEnvironment,
      ),
    );

    expect(callbackUrl.origin).toBe("http://localhost:3000");
    expect(callbackUrl.searchParams.get("appOrigin")).toBe(
      "http://localhost:3000",
    );
    expect(callbackUrl.toString()).not.toContain("0.0.0.0");
  });

  it("preserves localhost and the configured development LAN origin", () => {
    expect(
      resolvePublicAppOrigin("http://localhost:3000", developmentEnvironment),
    ).toBe("http://localhost:3000");
    expect(
      resolvePublicAppOrigin(
        "http://172.16.100.64:3000",
        developmentEnvironment,
      ),
    ).toBe("http://172.16.100.64:3000");
  });

  it("accepts an explicitly allowlisted changed LAN origin", () => {
    expect(
      resolvePublicAppOrigin("http://192.168.1.80:3000", {
        ...developmentEnvironment,
        allowedOrigins: "http://192.168.1.80:3000",
      }),
    ).toBe("http://192.168.1.80:3000");
  });

  it("falls back to the canonical origin for an unlisted host", () => {
    expect(
      resolvePublicAppOrigin("http://attacker.example", {
        nodeEnv: "production",
        siteUrl: "https://archive.example",
      }),
    ).toBe("https://archive.example");
  });

  it("requires a valid HTTPS canonical origin in production", () => {
    expect(() =>
      resolvePublicAppOrigin("http://0.0.0.0:3000", {
        nodeEnv: "production",
        siteUrl: "http://0.0.0.0:3000",
      }),
    ).toThrow("NEXT_PUBLIC_SITE_URL");
  });
});

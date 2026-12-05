import { describe, expect, it } from "vitest";
import {
  normalizeSocialLinkUrl,
  socialLinkPlatformFromUrl,
  validateSocialLinkForm,
} from "@/features/socials/server/validation";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("social link validation", () => {
  it.each([
    ["https://example.com/path", "https://example.com/path"],
    ["http://example.com", "http://example.com/"],
  ])("normalizes valid absolute external URLs", (input, expected) => {
    expect(normalizeSocialLinkUrl(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "mailto:hello@example.com",
    "example.com",
    "https://user:password@example.com",
    "ftp://example.com/file",
  ])("rejects unsafe or non-HTTP URL %s", (url) => {
    expect(normalizeSocialLinkUrl(url)).toBeNull();
  });

  it("derives the required schema platform from the URL host", () => {
    expect(socialLinkPlatformFromUrl("https://www.linkedin.com/in/example")).toBe(
      "linkedin.com",
    );
  });

  it("accepts public or private for creation and preserves unlisted for updates", () => {
    const values = {
      title: "Profile",
      url: "https://example.com",
      visibility: "unlisted",
    };
    expect(validateSocialLinkForm(form(values), "create")).toMatchObject({
      success: false,
      fieldErrors: { visibility: expect.any(String) },
    });
    expect(validateSocialLinkForm(form(values), "update")).toMatchObject({
      success: true,
      values: { visibility: "unlisted" },
    });
  });

  it("rejects duplicate values and blank titles", () => {
    const duplicate = form({
      title: "Profile",
      url: "https://example.com",
      visibility: "private",
    });
    duplicate.append("title", "Injected second value");
    expect(validateSocialLinkForm(duplicate, "create")).toMatchObject({
      success: false,
      fieldErrors: { title: expect.any(String) },
    });
    expect(
      validateSocialLinkForm(
        form({
          title: " ",
          url: "https://example.com",
          visibility: "public",
        }),
        "create",
      ),
    ).toMatchObject({ success: false, fieldErrors: { title: expect.any(String) } });
  });
});

import { describe, expect, it } from "vitest";
import { isPublicSkill } from "@/features/skills/data/skills";

describe("isPublicSkill", () => {
  it("requires verified, public, and published state together", () => {
    expect(
      isPublicSkill({
        status: "Verified",
        visibility: "Public",
        publicationState: "published",
      }),
    ).toBe(true);

    expect(
      isPublicSkill({
        status: "Pending verification",
        visibility: "Public",
        publicationState: "published",
      }),
    ).toBe(false);
    expect(
      isPublicSkill({
        status: "Verified",
        visibility: "Private",
        publicationState: "published",
      }),
    ).toBe(false);
    expect(
      isPublicSkill({
        status: "Verified",
        visibility: "Public",
        publicationState: "draft",
      }),
    ).toBe(false);
  });
});

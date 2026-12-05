import { describe, expect, it } from "vitest";
import { validateSkillForm } from "@/features/skills/server/validation";

const skillId = "a1111111-1111-4111-8111-111111111111";
const relatedSkillId = "b2222222-2222-4222-8222-222222222222";
const achievementId = "c3333333-3333-4333-8333-333333333333";

function validForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    slug: "typescript",
    title: "TypeScript",
    short_description: "Typed application development.",
    full_description: "A detailed description.",
    category: "Technical",
    level: "proficient",
    importance: "core",
    verification: "verified",
    visibility: "public",
    publication_state: "published",
    sort_order: "2",
    ...overrides,
  })) {
    form.set(key, value);
  }
  return form;
}

describe("validateSkillForm", () => {
  it("accepts schema-supported values and custom text categories, normalizing UUIDs", () => {
    const form = validForm({ id: skillId.toUpperCase(), category: "Systems Thinking" });
    form.append("achievement_ids", achievementId.toUpperCase());
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: relatedSkillId.toUpperCase(),
        relationship_type: "  used-with  ",
      }),
    );

    expect(validateSkillForm(form)).toMatchObject({
      success: true,
      values: {
        id: skillId,
        category: "Systems Thinking",
        achievement_ids: [achievementId],
        skill_relationships: [
          { related_skill_id: relatedSkillId, relationship_type: "used-with" },
        ],
      },
    });
  });

  it("accepts only the existing verification states", () => {
    for (const verification of ["draft", "pending_verification", "verified"]) {
      const publishable = verification === "verified";
      expect(
        validateSkillForm(
          validForm({
            verification,
            visibility: publishable ? "public" : "private",
            publication_state: publishable ? "published" : "draft",
          }),
        ).success,
      ).toBe(true);
    }

    const unsupported = validateSkillForm(validForm({ verification: "revoked" }));
    expect(unsupported).toMatchObject({
      success: false,
      fieldErrors: { verification: "Choose a valid verification state." },
    });
  });

  it("enforces verified public publication and featured-state rules", () => {
    const unpublished = validateSkillForm(
      validForm({ verification: "pending_verification" }),
    );
    expect(unpublished).toMatchObject({
      success: false,
      fieldErrors: { verification: expect.stringContaining("must be verified") },
    });

    const invalidFeatured = validForm({
      verification: "draft",
      visibility: "private",
      publication_state: "draft",
      featured: "on",
    });
    expect(validateSkillForm(invalidFeatured)).toMatchObject({
      success: false,
      fieldErrors: { featured: expect.stringContaining("Only a verified") },
    });
  });

  it("rejects self-referencing, duplicate, malformed and empty-type skill links", () => {
    const self = validForm({ id: skillId });
    self.append(
      "skill_relationships",
      JSON.stringify({ related_skill_id: skillId, relationship_type: "depends-on" }),
    );
    expect(validateSkillForm(self)).toMatchObject({
      success: false,
      fieldErrors: { skill_relationships: "A skill cannot be related to itself." },
    });

    const duplicate = validForm();
    const relation = JSON.stringify({
      related_skill_id: relatedSkillId,
      relationship_type: "collaborates-with",
    });
    duplicate.append("skill_relationships", relation);
    duplicate.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: relatedSkillId.toUpperCase(),
        relationship_type: " Collaborates-with ",
      }),
    );
    expect(validateSkillForm(duplicate)).toMatchObject({
      success: false,
      fieldErrors: { skill_relationships: "Duplicate skill relationships are not allowed." },
    });

    const invalidTarget = validForm();
    invalidTarget.append(
      "skill_relationships",
      JSON.stringify({ related_skill_id: "not-a-uuid", relationship_type: "related" }),
    );
    expect(validateSkillForm(invalidTarget)).toMatchObject({
      success: false,
      fieldErrors: { skill_relationships: "Choose a valid related skill." },
    });

    const emptyType = validForm();
    emptyType.append(
      "skill_relationships",
      JSON.stringify({ related_skill_id: relatedSkillId, relationship_type: "  " }),
    );
    expect(validateSkillForm(emptyType)).toMatchObject({
      success: false,
      fieldErrors: { skill_relationships: expect.stringContaining("relationship type") },
    });
  });

  it("rejects duplicate normalized relationship IDs and invalid schema values", () => {
    const duplicateAchievements = validForm();
    duplicateAchievements.append("achievement_ids", achievementId);
    duplicateAchievements.append("achievement_ids", achievementId.toUpperCase());
    expect(validateSkillForm(duplicateAchievements)).toMatchObject({
      success: false,
      fieldErrors: { achievement_ids: "Duplicate related records are not allowed." },
    });

    expect(validateSkillForm(validForm({ level: "expert" }))).toMatchObject({
      success: false,
      fieldErrors: { level: "Choose a valid skill level." },
    });
    expect(validateSkillForm(validForm({ importance: "major" }))).toMatchObject({
      success: false,
      fieldErrors: { importance: "Choose a valid importance." },
    });
  });

  it("rejects malformed slugs and sort orders", () => {
    const malformed = validateSkillForm(validForm({ slug: "Not A Slug", sort_order: "2.5" }));
    expect(malformed).toMatchObject({
      success: false,
      fieldErrors: {
        slug: expect.any(String),
        sort_order: "Sort order must be an integer.",
      },
    });
  });
});

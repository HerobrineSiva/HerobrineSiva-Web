import { describe, expect, it } from "vitest";
import {
  validateCertificateForm,
  type CertificateValidation,
  type CertificateValidationFieldErrors,
} from "@/features/certificates/server/validation";

const firstRelationId = "a1111111-1111-4111-8111-111111111111";
const secondRelationId = "b2222222-2222-4222-8222-222222222222";

function createValidCertificateForm(): FormData {
  const formData = new FormData();
  formData.set("slug", "aws-solutions-architect");
  formData.set("title", "AWS Certified Solutions Architect");
  formData.set("issuer", "Amazon Web Services");
  formData.set("description", "Demonstrated ability to design secure AWS architectures.");
  formData.set("issued_on", "2025-06-15");
  formData.set("verification", "verified");
  formData.set("visibility", "public");
  formData.set("publication_state", "published");
  formData.set("sort_order", "10");
  formData.set("credential_reference", "AWS-REF-99881122");
  formData.set("private_notes", "Verified through the issuer portal.");
  return formData;
}

function expectInvalid(
  result: CertificateValidation,
  field: keyof CertificateValidationFieldErrors,
) {
  expect(result.success).toBe(false);
  if (result.success) throw new Error("Expected certificate validation to fail.");
  expect(result.fieldErrors[field]).toBeDefined();
}

describe("validateCertificateForm", () => {
  it("accepts a valid public, published, verified certificate", () => {
    const result = validateCertificateForm(createValidCertificateForm());

    expect(result).toMatchObject({
      success: true,
      values: {
        slug: "aws-solutions-architect",
        issued_on: "2025-06-15",
        verification: "verified",
        visibility: "public",
        publication_state: "published",
        sort_order: 10,
        credential_reference: "AWS-REF-99881122",
      },
    });
  });

  it("rejects a form with required fields missing", () => {
    const result = validateCertificateForm(new FormData());

    expectInvalid(result, "slug");
    if (!result.success) {
      expect(result.fieldErrors).toMatchObject({
        title: expect.any(String),
        issuer: expect.any(String),
        description: expect.any(String),
        verification: expect.any(String),
        visibility: expect.any(String),
        publication_state: expect.any(String),
      });
    }
  });

  it("rejects invalid and duplicate relationship identifiers", () => {
    const invalidIdForm = createValidCertificateForm();
    invalidIdForm.append("achievement_ids", "not-a-uuid");
    expectInvalid(validateCertificateForm(invalidIdForm), "achievement_ids");

    const duplicateIdForm = createValidCertificateForm();
    duplicateIdForm.append("skill_ids", firstRelationId);
    duplicateIdForm.append("skill_ids", firstRelationId);
    expectInvalid(validateCertificateForm(duplicateIdForm), "skill_ids");
  });

  it("rejects invalid calendar dates", () => {
    for (const issuedOn of ["2025-02-29", "2026-02-31", "2025/06/15"]) {
      const formData = createValidCertificateForm();
      formData.set("issued_on", issuedOn);
      expectInvalid(validateCertificateForm(formData), "issued_on");
    }
  });

  it("rejects invalid verification, visibility, and publication values", () => {
    for (const [field, value] of [
      ["verification", "unknown"],
      ["visibility", "internal"],
      ["publication_state", "scheduled"],
    ] as const) {
      const formData = createValidCertificateForm();
      formData.set(field, value);
      expectInvalid(validateCertificateForm(formData), field);
    }
  });

  it("requires verified status before public publication", () => {
    const formData = createValidCertificateForm();
    formData.set("verification", "pending_verification");

    expectInvalid(validateCertificateForm(formData), "verification");
  });

  it("requires featured certificates to be verified, public, and published", () => {
    const ineligibleForm = createValidCertificateForm();
    ineligibleForm.set("visibility", "private");
    ineligibleForm.set("featured", "on");
    expectInvalid(validateCertificateForm(ineligibleForm), "featured");

    const eligibleForm = createValidCertificateForm();
    eligibleForm.set("featured", "on");
    expect(validateCertificateForm(eligibleForm)).toMatchObject({
      success: true,
      values: { featured: true },
    });
  });

  it("enforces private metadata length limits", () => {
    const credentialReferenceForm = createValidCertificateForm();
    credentialReferenceForm.set("credential_reference", "x".repeat(256));
    expectInvalid(validateCertificateForm(credentialReferenceForm), "credential_reference");

    const privateNotesForm = createValidCertificateForm();
    privateNotesForm.set("private_notes", "x".repeat(5001));
    expectInvalid(validateCertificateForm(privateNotesForm), "private_notes");
  });
});

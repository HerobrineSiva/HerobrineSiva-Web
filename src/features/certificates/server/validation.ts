export const certificateVerificationStates = [
  "draft",
  "pending_verification",
  "verified",
] as const;

export const certificateVisibilityStates = [
  "private",
  "unlisted",
  "public",
] as const;

export const certificatePublicationStates = [
  "draft",
  "published",
  "archived",
] as const;

export type CertificateVerificationState =
  (typeof certificateVerificationStates)[number];
export type CertificateVisibilityState =
  (typeof certificateVisibilityStates)[number];
export type CertificatePublicationState =
  (typeof certificatePublicationStates)[number];

export type CertificateFormValues = {
  id?: string;
  slug: string;
  title: string;
  issuer: string;
  description: string;
  issued_on: string | null;
  verification: CertificateVerificationState;
  visibility: CertificateVisibilityState;
  publication_state: CertificatePublicationState;
  featured: boolean;
  sort_order: number;
  credential_reference: string | null;
  private_notes: string | null;
  achievement_ids: string[];
  skill_ids: string[];
  project_ids: string[];
  media_ids: string[];
};

export type CertificateValidationFieldErrors = Partial<
  Record<keyof CertificateFormValues, string>
>;

export type CertificateValidation =
  | { success: true; values: CertificateFormValues }
  | { success: false; fieldErrors: CertificateValidationFieldErrors };

export type CertificateAdminRecord = {
  id?: string;
  slug?: string;
  title?: string;
  issuer?: string;
  description?: string;
  issued_on?: string | null;
  verification?: CertificateVerificationState;
  visibility?: CertificateVisibilityState;
  publication_state?: CertificatePublicationState;
  featured?: boolean;
  sort_order?: number;
  credential_reference?: string | null;
  private_notes?: string | null;
  achievement_ids?: string[];
  skill_ids?: string[];
  project_ids?: string[];
  media_ids?: string[];
};

/**
 * Standard RFC 4122 (versions 1-5) and RFC 9562 (versions 6-8) variant 1 UUID.
 */
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function getFormEntry(
  formData: FormData,
  name: string,
): { value: string; isFile: boolean; exists: boolean } {
  const raw = formData.get(name);
  if (raw === null) {
    return { value: "", isFile: false, exists: false };
  }
  if (typeof raw !== "string") {
    return { value: "", isFile: true, exists: true };
  }
  return { value: raw.trim(), isFile: false, exists: true };
}

function isOneOf<T extends readonly string[]>(
  value: string,
  options: T,
): value is T[number] {
  return (options as readonly string[]).includes(value);
}

function parseCheckbox(
  formData: FormData,
  name: string,
): { value: boolean; error?: string } {
  // HTML checkboxes may submit a hidden fallback (e.g., "off") and the actual value.
  // We enforce a strict contract: exactly one entry must be present if the checkbox is checked.
  // Accepted true values: "on", "true", "1" (case‑insensitive).
  // Absence of the field means unchecked (false). Any other value or multiple entries cause an error.
  const entries = formData.getAll(name);
  if (entries.length === 0) {
    // Unchecked – field omitted.
    return { value: false };
  }
  if (entries.length > 1) {
    // Multiple submissions (e.g., hidden fallback + checked) are ambiguous.
    return { value: false, error: "Featured checkbox submitted multiple values; expected a single entry." };
  }
  const raw = entries[0];
  if (typeof raw !== "string") {
    return { value: false, error: "Featured must be a valid checkbox value." };
  }
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "on" || trimmed === "true" || trimmed === "1") {
    return { value: true };
  }
  if (
    trimmed === "" ||
    trimmed === "off" ||
    trimmed === "false" ||
    trimmed === "0"
  ) {
    return { value: false };
  }
  return { value: false, error: "Featured must be a valid checkbox value." };
}

function parseRelationIds(
  formData: FormData,
  name: string,
  label: string,
): { ids: string[]; error?: string } {
  const entries = formData.getAll(name);
  const ids: string[] = [];

  for (const entry of entries) {
    if (typeof entry !== "string") {
      return {
        ids: [],
        error: `Invalid file input received for related ${label}.`,
      };
    }
    const trimmed = entry.trim();
    if (trimmed === "") {
      // Ignore empty selection placeholder
      continue;
    }
    // Normalize UUID to lowercase for case‑insensitive duplicate detection
    const lowered = trimmed.toLowerCase();
    ids.push(lowered);
  }

  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    return {
      ids: [...unique],
      error: `Duplicate related ${label} selections are not allowed.`,
    };
  }

  if (ids.length > 20) {
    return {
      ids,
      error: `At most 20 related ${label} records can be attached.`,
    };
  }

  if (ids.some((id) => !uuidPattern.test(id))) {
    return {
      ids,
      error: `One or more related ${label} identifiers are invalid.`,
    };
  }

  return { ids };
}

export function validateCertificateForm(
  formData: FormData,
): CertificateValidation {
  const errors: CertificateValidationFieldErrors = {};

  // Validate ID if provided
  let id: string | undefined;
  const idEntry = getFormEntry(formData, "id");
  if (idEntry.isFile) {
    errors.id = "The certificate identifier is invalid.";
  } else if (idEntry.value !== "") {
    if (!uuidPattern.test(idEntry.value)) {
      errors.id = "The certificate identifier is invalid.";
    } else {
      id = idEntry.value.toLowerCase();
    }
  }

  // Validate slug
  let slug = "";
  const slugEntry = getFormEntry(formData, "slug");
  if (slugEntry.isFile) {
    errors.slug =
      "Enter a slug of 1–120 lowercase letters, numbers, and single hyphens.";
  } else {
    slug = slugEntry.value;
    if (!slug || slug.length > 120 || !slugPattern.test(slug)) {
      errors.slug =
        "Enter a slug of 1–120 lowercase letters, numbers, and single hyphens.";
    }
  }

  // Validate title
  let title = "";
  const titleEntry = getFormEntry(formData, "title");
  if (titleEntry.isFile) {
    errors.title = "Enter a title of at most 160 characters.";
  } else {
    title = titleEntry.value;
    if (!title || title.length > 160) {
      errors.title = "Enter a title of at most 160 characters.";
    }
  }

  // Validate issuer
  let issuer = "";
  const issuerEntry = getFormEntry(formData, "issuer");
  if (issuerEntry.isFile) {
    errors.issuer = "Enter an issuer of at most 160 characters.";
  } else {
    issuer = issuerEntry.value;
    if (!issuer || issuer.length > 160) {
      errors.issuer = "Enter an issuer of at most 160 characters.";
    }
  }

  // Validate description
  let description = "";
  const descriptionEntry = getFormEntry(formData, "description");
  if (descriptionEntry.isFile) {
    errors.description = "Enter a description of at most 10,000 characters.";
  } else {
    description = descriptionEntry.value;
    if (!description || description.length > 10000) {
      errors.description = "Enter a description of at most 10,000 characters.";
    }
  }

  // Validate issued_on
  let issuedOn: string | null = null;
  const issuedOnEntry = getFormEntry(formData, "issued_on");
  if (issuedOnEntry.isFile) {
    errors.issued_on = "Issued date must be a valid text date.";
  } else if (issuedOnEntry.value !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issuedOnEntry.value)) {
      errors.issued_on = "Enter a valid date in YYYY-MM-DD format.";
    } else {
      const [yearStr, monthStr, dayStr] = issuedOnEntry.value.split("-");
      const year = Number(yearStr);
      const month = Number(monthStr);
      const day = Number(dayStr);
      const parsedDate = new Date(`${issuedOnEntry.value}T00:00:00Z`);

      if (
        year === 0 ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.getUTCFullYear() !== year ||
        parsedDate.getUTCMonth() + 1 !== month ||
        parsedDate.getUTCDate() !== day
      ) {
        errors.issued_on = "Enter a valid calendar date.";
      } else {
        issuedOn = issuedOnEntry.value;
      }
    }
  }

  // Validate enums
  const verificationEntry = getFormEntry(formData, "verification");
  const verification = verificationEntry.value;
  if (!isOneOf(verification, certificateVerificationStates)) {
    errors.verification = "Choose a valid verification state.";
  }

  const visibilityEntry = getFormEntry(formData, "visibility");
  const visibility = visibilityEntry.value;
  if (!isOneOf(visibility, certificateVisibilityStates)) {
    errors.visibility = "Choose a valid visibility.";
  }

  const publicationEntry = getFormEntry(formData, "publication_state");
  const publicationState = publicationEntry.value;
  if (!isOneOf(publicationState, certificatePublicationStates)) {
    errors.publication_state = "Choose a valid publication state.";
  }

  // Validate sort_order
  let sortOrder = 0;
  const sortOrderEntry = getFormEntry(formData, "sort_order");
  if (sortOrderEntry.isFile) {
    errors.sort_order = "Sort order must be a valid integer.";
  } else if (sortOrderEntry.value !== "") {
    if (!/^-?\d+$/.test(sortOrderEntry.value)) {
      errors.sort_order =
        "Sort order must be an integer between -100,000 and 100,000.";
    } else {
      const parsed = Number(sortOrderEntry.value);
      if (parsed < -100000 || parsed > 100000) {
        errors.sort_order =
          "Sort order must be an integer between -100,000 and 100,000.";
      } else {
        sortOrder = parsed;
      }
    }
  }

  // Validate private metadata
  let credentialReference: string | null = null;
  const credentialEntry = getFormEntry(formData, "credential_reference");
  if (credentialEntry.isFile) {
    errors.credential_reference = "Credential reference must be a text value.";
  } else if (credentialEntry.value !== "") {
    if (credentialEntry.value.length > 255) {
      errors.credential_reference =
        "Credential reference must be at most 255 characters.";
    } else {
      credentialReference = credentialEntry.value;
    }
  }

  let privateNotes: string | null = null;
  const notesEntry = getFormEntry(formData, "private_notes");
  if (notesEntry.isFile) {
    errors.private_notes = "Private notes must be a text value.";
  } else if (notesEntry.value !== "") {
    if (notesEntry.value.length > 5000) {
      errors.private_notes = "Private notes must be at most 5,000 characters.";
    } else {
      privateNotes = notesEntry.value;
    }
  }

  // Validate checkbox
  const featuredResult = parseCheckbox(formData, "featured");
  if (featuredResult.error) {
    errors.featured = featuredResult.error;
  }
  const featured = featuredResult.value;

  // Validate relationships
  const achievements = parseRelationIds(
    formData,
    "achievement_ids",
    "achievement",
  );
  if (achievements.error) errors.achievement_ids = achievements.error;

  const skills = parseRelationIds(formData, "skill_ids", "skill");
  if (skills.error) errors.skill_ids = skills.error;

  const projects = parseRelationIds(formData, "project_ids", "project");
  if (projects.error) errors.project_ids = projects.error;

  const media = parseRelationIds(formData, "media_ids", "media");
  if (media.error) errors.media_ids = media.error;

  // Business Rule 1: A certificate cannot be publicly published unless verification is verified.
  if (
    visibility === "public" &&
    publicationState === "published" &&
    verification !== "verified"
  ) {
    errors.verification =
      "A public certificate must be verified before it can be published.";
  }

  // Business Rule 2: A certificate cannot be featured unless it is verified, public, and published.
  if (
    featured &&
    !(
      visibility === "public" &&
      publicationState === "published" &&
      verification === "verified"
    )
  ) {
    errors.featured =
      "Only a verified, public, published certificate can be featured.";
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, fieldErrors: errors };
  }

  return {
    success: true,
    values: {
      id,
      slug,
      title,
      issuer,
      description,
      issued_on: issuedOn,
      verification: verification as CertificateVerificationState,
      visibility: visibility as CertificateVisibilityState,
      publication_state: publicationState as CertificatePublicationState,
      featured,
      sort_order: sortOrder,
      credential_reference: credentialReference,
      private_notes: privateNotes,
      achievement_ids: achievements.ids,
      skill_ids: skills.ids,
      project_ids: projects.ids,
      media_ids: media.ids,
    },
  };
}

export function certificateFormDefaults(
  record?: CertificateAdminRecord,
): CertificateFormValues {
  return {
    ...(record?.id ? { id: record.id } : {}),
    slug: record?.slug ?? "",
    title: record?.title ?? "",
    issuer: record?.issuer ?? "",
    description: record?.description ?? "",
    issued_on: record?.issued_on ?? null,
    verification: record?.verification ?? "draft",
    visibility: record?.visibility ?? "private",
    publication_state: record?.publication_state ?? "draft",
    featured: record?.featured ?? false,
    sort_order: record?.sort_order ?? 0,
    credential_reference: record?.credential_reference ?? null,
    private_notes: record?.private_notes ?? null,
    achievement_ids: record?.achievement_ids ?? [],
    skill_ids: record?.skill_ids ?? [],
    project_ids: record?.project_ids ?? [],
    media_ids: record?.media_ids ?? [],
  };
}

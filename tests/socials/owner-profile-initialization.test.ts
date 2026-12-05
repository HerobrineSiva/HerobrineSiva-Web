import { describe, expect, it } from "vitest";

/**
 * Unit simulation tests for the in-database RPC verification and catalog logic of initialize_owner_profile().
 * Evaluates the exact PostgreSQL logic and edge cases implemented in:
 * supabase/migrations/20261122000000_owner_profile_initialization.sql
 *
 * NOTE: These are simulated behavior tests executing in Vitest (Node.js).
 * They are NOT live PostgreSQL integration tests.
 */

type JwtClaim = {
  aal?: string;
  amr?: unknown;
  [key: string]: unknown;
};

type UserRecord = {
  id: string;
  role: "owner" | "admin" | "visitor";
  disabled_at: string | null;
};

type ProfileRecord = {
  id: string;
  slug: string;
  display_name: string;
  visibility: "public" | "private" | "unlisted";
  publication_state: "published" | "draft" | "archived";
};

type ProfileOwnerRecord = {
  profile_id: string;
  user_id: string;
};

type MockIndexCatalog = {
  relationExists: boolean;
  relkind?: "i" | "r" | "v"; // i = index, r = table, v = view
  tableOid?: string | null;
  indisunique?: boolean | null;
  indisvalid?: boolean | null;
  indisready?: boolean | null;
  indnatts?: number | null;
  attname?: string | null;
  indpred?: string | null;
};

function validateIndexCatalog(catalog: MockIndexCatalog): { valid: true } | { valid: false; errcode: string; error: string } {
  if (!catalog.relationExists) {
    return { valid: true }; // Migration proceeds to CREATE INDEX
  }

  if (catalog.relkind !== "i") {
    return {
      valid: false,
      errcode: "42809",
      error: `Relation public.users_single_active_owner_idx exists but is not an index (relkind = ${catalog.relkind}).`,
    };
  }

  if (
    catalog.tableOid === undefined ||
    catalog.tableOid === null ||
    catalog.indisunique === undefined ||
    catalog.indisunique === null ||
    catalog.indisvalid === undefined ||
    catalog.indisvalid === null ||
    catalog.indisready === undefined ||
    catalog.indisready === null ||
    catalog.indnatts === undefined ||
    catalog.indnatts === null ||
    catalog.attname === undefined ||
    catalog.attname === null ||
    catalog.indpred === undefined ||
    catalog.indpred === null
  ) {
    return {
      valid: false,
      errcode: "42809",
      error: "Existing relation public.users_single_active_owner_idx has incomplete, invalid, or non-partial catalog metadata.",
    };
  }

  if (catalog.tableOid !== "public.users") {
    return {
      valid: false,
      errcode: "42809",
      error: `Index public.users_single_active_owner_idx belongs to table ${catalog.tableOid} instead of public.users.`,
    };
  }

  if (
    catalog.indisunique !== true ||
    catalog.indisvalid !== true ||
    catalog.indisready !== true ||
    catalog.indnatts !== 1 ||
    catalog.attname !== "role"
  ) {
    return {
      valid: false,
      errcode: "42809",
      error: "Existing index public.users_single_active_owner_idx definition is incompatible or invalid.",
    };
  }

  const predRegex1 = /^\s*\(+\s*role\s*=\s*'owner'(:+(public\.)?user_role)?\s*\)+\s+AND\s+\(+\s*disabled_at\s+IS\s+NULL\s*\)+\s*$/i;
  const predRegex2 = /^\s*\(+\s*disabled_at\s+IS\s+NULL\s*\)+\s+AND\s+\(+\s*role\s*=\s*'owner'(:+(public\.)?user_role)?\s*\)+\s*$/i;

  const predValid = predRegex1.test(catalog.indpred) || predRegex2.test(catalog.indpred);
  if (!predValid) {
    return {
      valid: false,
      errcode: "42809",
      error: `Existing index public.users_single_active_owner_idx has an unexpected predicate: ${catalog.indpred}`,
    };
  }

  return { valid: true };
}

function simulateInitializeOwnerProfile(params: {
  authUid: string | null;
  isAdmin: boolean;
  users: UserRecord[];
  jwt: JwtClaim | null;
  clockEpoch: number;
  profiles: ProfileRecord[];
  profileOwners: ProfileOwnerRecord[];
}): { status: "success"; profileId: string } | { status: "error"; errcode: string; message: string } {
  const { authUid, isAdmin, users, jwt, clockEpoch, profiles, profileOwners } = params;

  // Check 1: Must be authenticated
  if (!authUid) {
    return {
      status: "error",
      errcode: "42501",
      message: "An active authenticated owner is required.",
    };
  }

  // Check 2: Must satisfy private.is_admin()
  if (!isAdmin) {
    return {
      status: "error",
      errcode: "42501",
      message: "An active authenticated owner is required.",
    };
  }

  // Check 3: Active owner count (simulating initial count, FOR UPDATE lock, and re-check)
  const initialActiveOwners = users.filter(
    (u) => u.role === "owner" && u.disabled_at === null,
  );
  if (initialActiveOwners.length !== 1) {
    return {
      status: "error",
      errcode: "42501",
      message: "Exactly one active owner is required to initialize the profile.",
    };
  }

  // Re-check after lock
  const lockedActiveOwners = users.filter(
    (u) => u.role === "owner" && u.disabled_at === null,
  );
  if (lockedActiveOwners.length !== 1) {
    return {
      status: "error",
      errcode: "42501",
      message: "Exactly one active owner is required to initialize the profile.",
    };
  }

  // Check 4: Caller must be the single active owner
  const canonicalOwner = lockedActiveOwners[0];
  if (!canonicalOwner || canonicalOwner.id !== authUid) {
    return {
      status: "error",
      errcode: "42501",
      message: "Only the designated active owner can initialize this profile.",
    };
  }

  // Check 5: Defensive in-database fresh TOTP validation
  if (!jwt || typeof jwt !== "object") {
    return {
      status: "error",
      errcode: "42501",
      message: "Authentication claims could not be verified.",
    };
  }

  if (jwt.aal !== "aal2") {
    return {
      status: "error",
      errcode: "42501",
      message: "AAL2 authentication is required.",
    };
  }

  if (!Array.isArray(jwt.amr)) {
    return {
      status: "error",
      errcode: "42501",
      message: "Authentication method references are missing or invalid.",
    };
  }

  let hasFreshTotp = false;
  for (const entry of jwt.amr) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      "method" in entry &&
      (entry as Record<string, unknown>).method === "totp" &&
      "timestamp" in entry &&
      typeof (entry as Record<string, unknown>).timestamp === "number"
    ) {
      const ts = (entry as Record<string, unknown>).timestamp as number;
      const diff = clockEpoch - ts;
      if (diff >= -15 && diff <= 120) {
        hasFreshTotp = true;
        break;
      }
    }
  }

  if (!hasFreshTotp) {
    return {
      status: "error",
      errcode: "42501",
      message: "Fresh TOTP authentication within the last 2 minutes is required.",
    };
  }

  // Check 6: Conflicting profile records
  const matchingProfiles = profiles.filter(
    (p) => p.slug === "herobrinesiva" || p.display_name === "HerobrineSiva",
  );
  if (matchingProfiles.length > 1) {
    return {
      status: "error",
      errcode: "23505",
      message: "Multiple profile records match the canonical identity.",
    };
  }

  let profile = matchingProfiles[0];
  if (profile) {
    if (profile.slug !== "herobrinesiva" || profile.display_name !== "HerobrineSiva") {
      return {
        status: "error",
        errcode: "23505",
        message: "A matching identity exists with a different canonical slug.",
      };
    }
    if (profile.visibility !== "public" || profile.publication_state !== "published") {
      return {
        status: "error",
        errcode: "23514",
        message: "The existing profile is not public and published.",
      };
    }
  } else {
    profile = {
      id: "new-profile-id",
      slug: "herobrinesiva",
      display_name: "HerobrineSiva",
      visibility: "public",
      publication_state: "published",
    };
    profiles.push(profile);
  }

  // Check owner's existing profile
  const existingUserAssociation = profileOwners.find((po) => po.user_id === authUid);
  if (existingUserAssociation) {
    if (existingUserAssociation.profile_id !== profile.id) {
      return {
        status: "error",
        errcode: "23505",
        message: "The authenticated owner is already associated with another profile.",
      };
    }
    return { status: "success", profileId: profile.id };
  }

  // Check profile's existing owner
  const existingProfileAssociation = profileOwners.find((po) => po.profile_id === profile.id);
  if (existingProfileAssociation && existingProfileAssociation.user_id !== authUid) {
    return {
      status: "error",
      errcode: "23505",
      message: "The canonical profile is already associated with another owner.",
    };
  }

  profileOwners.push({ profile_id: profile.id, user_id: authUid });
  return { status: "success", profileId: profile.id };
}

describe("initialize_owner_profile Catalog & Runtime Simulation Tests", () => {
  const ownerId = "owner-uuid-1111";
  const now = 1732260000;

  const validJwt: JwtClaim = {
    aal: "aal2",
    amr: [
      { method: "password", timestamp: now - 3600 },
      { method: "totp", timestamp: now - 30 },
    ],
  };

  const baseParams = (): {
    authUid: string | null;
    isAdmin: boolean;
    users: UserRecord[];
    jwt: JwtClaim | null;
    clockEpoch: number;
    profiles: ProfileRecord[];
    profileOwners: ProfileOwnerRecord[];
  } => ({
    authUid: ownerId,
    isAdmin: true,
    users: [{ id: ownerId, role: "owner", disabled_at: null }],
    jwt: { ...validJwt },
    clockEpoch: now,
    profiles: [],
    profileOwners: [],
  });

  describe("Catalog Validation for users_single_active_owner_idx", () => {
    it("accepts when no relation exists yet (clean migration create)", () => {
      const result = validateIndexCatalog({ relationExists: false });
      expect(result).toEqual({ valid: true });
    });

    it("accepts when index exists with valid metadata and standard typecast predicate", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.users",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: "((role = 'owner'::public.user_role) AND (disabled_at IS NULL))",
      });
      expect(result).toEqual({ valid: true });
    });

    it("accepts when index exists with unqualified user_role cast or reversed terms", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.users",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: "((disabled_at IS NULL) AND (role = 'owner'::user_role))",
      });
      expect(result).toEqual({ valid: true });
    });

    it("rejects when same-named relation is a non-index (e.g. table or view)", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "r",
      });
      expect(result).toEqual({
        valid: false,
        errcode: "42809",
        error: "Relation public.users_single_active_owner_idx exists but is not an index (relkind = r).",
      });
    });

    it("rejects when index belongs to a different table", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.profiles",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: "((role = 'owner'::user_role) AND (disabled_at IS NULL))",
      });
      expect(result).toEqual({
        valid: false,
        errcode: "42809",
        error: "Index public.users_single_active_owner_idx belongs to table public.profiles instead of public.users.",
      });
    });

    it("rejects non-partial index (NULL predicate in catalog)", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.users",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: null,
      });
      expect(result).toEqual({
        valid: false,
        errcode: "42809",
        error: "Existing relation public.users_single_active_owner_idx has incomplete, invalid, or non-partial catalog metadata.",
      });
    });

    it("rejects when index has an arbitrary cast (e.g. ::text) or incomplete predicate", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.users",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: "((role = 'owner'::text) AND (disabled_at IS NULL))",
      });
      expect(result).toEqual({
        valid: false,
        errcode: "42809",
        error: "Existing index public.users_single_active_owner_idx has an unexpected predicate: ((role = 'owner'::text) AND (disabled_at IS NULL))",
      });
    });

    it("rejects when index has extra columns in the predicate or an OR clause", () => {
      const result = validateIndexCatalog({
        relationExists: true,
        relkind: "i",
        tableOid: "public.users",
        indisunique: true,
        indisvalid: true,
        indisready: true,
        indnatts: 1,
        attname: "role",
        indpred: "((role = 'owner'::user_role) OR (disabled_at IS NULL))",
      });
      expect(result).toEqual({
        valid: false,
        errcode: "42809",
        error: "Existing index public.users_single_active_owner_idx has an unexpected predicate: ((role = 'owner'::user_role) OR (disabled_at IS NULL))",
      });
    });
  });

  describe("Runtime Function Simulation", () => {
    it("succeeds when exactly one active owner presents fresh TOTP (AAL2)", () => {
      const params = baseParams();
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({ status: "success", profileId: "new-profile-id" });
      expect(params.profiles).toHaveLength(1);
      expect(params.profileOwners).toEqual([
        { profile_id: "new-profile-id", user_id: ownerId },
      ]);
    });

    it("is idempotent: repeated initialization succeeds without duplicate associations", () => {
      const params = baseParams();
      const firstResult = simulateInitializeOwnerProfile(params);
      expect(firstResult.status).toBe("success");

      const secondResult = simulateInitializeOwnerProfile(params);
      expect(secondResult).toEqual(firstResult);
      expect(params.profiles).toHaveLength(1);
      expect(params.profileOwners).toHaveLength(1);
    });

    it("rejects when authUid is null (unauthenticated)", () => {
      const params = baseParams();
      params.authUid = null;
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "An active authenticated owner is required.",
      });
    });

    it("rejects when private.is_admin() is false", () => {
      const params = baseParams();
      params.isAdmin = false;
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "An active authenticated owner is required.",
      });
    });

    it("rejects when zero active owners exist", () => {
      const params = baseParams();
      params.users = [{ id: ownerId, role: "owner", disabled_at: "2026-01-01" }];
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Exactly one active owner is required to initialize the profile.",
      });
    });

    it("rejects when more than one active owner exists (concurrency conflict)", () => {
      const params = baseParams();
      params.users = [
        { id: ownerId, role: "owner", disabled_at: null },
        { id: "second-owner-uuid", role: "owner", disabled_at: null },
      ];
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Exactly one active owner is required to initialize the profile.",
      });
    });

    it("rejects when the caller is an active admin but not the designated owner", () => {
      const params = baseParams();
      params.authUid = "admin-uuid-2222";
      params.users = [
        { id: ownerId, role: "owner", disabled_at: null },
        { id: "admin-uuid-2222", role: "admin", disabled_at: null },
      ];
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Only the designated active owner can initialize this profile.",
      });
    });

    it("rejects when AAL is not aal2", () => {
      const params = baseParams();
      params.jwt = { aal: "aal1", amr: [{ method: "password", timestamp: now }] };
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "AAL2 authentication is required.",
      });
    });

    it("rejects when AMR is missing or malformed", () => {
      const params = baseParams();
      params.jwt = { aal: "aal2", amr: "not-an-array" };
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Authentication method references are missing or invalid.",
      });
    });

    it("rejects when TOTP timestamp is stale (> 120 seconds old)", () => {
      const params = baseParams();
      params.jwt = {
        aal: "aal2",
        amr: [{ method: "totp", timestamp: now - 121 }],
      };
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Fresh TOTP authentication within the last 2 minutes is required.",
      });
    });

    it("accepts TOTP timestamp within allowable future clock skew (<= 15 seconds)", () => {
      const params = baseParams();
      params.jwt = {
        aal: "aal2",
        amr: [{ method: "totp", timestamp: now + 10 }],
      };
      const result = simulateInitializeOwnerProfile(params);
      expect(result.status).toBe("success");
    });

    it("rejects when TOTP timestamp exceeds future clock skew (> 15 seconds)", () => {
      const params = baseParams();
      params.jwt = {
        aal: "aal2",
        amr: [{ method: "totp", timestamp: now + 16 }],
      };
      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "42501",
        message: "Fresh TOTP authentication within the last 2 minutes is required.",
      });
    });

    it("rejects when canonical profile is already associated with another owner", () => {
      const params = baseParams();
      const existingProfile: ProfileRecord = {
        id: "profile-123",
        slug: "herobrinesiva",
        display_name: "HerobrineSiva",
        visibility: "public",
        publication_state: "published",
      };
      params.profiles = [existingProfile];
      params.profileOwners = [{ profile_id: "profile-123", user_id: "other-user" }];

      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "23505",
        message: "The canonical profile is already associated with another owner.",
      });
    });

    it("rejects when caller already owns another profile", () => {
      const params = baseParams();
      params.profileOwners = [{ profile_id: "different-profile-id", user_id: ownerId }];

      const result = simulateInitializeOwnerProfile(params);
      expect(result).toEqual({
        status: "error",
        errcode: "23505",
        message: "The authenticated owner is already associated with another profile.",
      });
    });
  });
});

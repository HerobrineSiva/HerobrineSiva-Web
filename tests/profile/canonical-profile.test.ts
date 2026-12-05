import { describe, expect, it } from "vitest";
import {
  resolveCanonicalProfile,
  resolveOwnerCanonicalProfile,
} from "@/features/profile/server/canonical-profile";

const profileId = "profile-uuid-1";
const ownerUserId = "owner-user-uuid-1";

type QueryCall = {
  table: string;
  columns: string;
  filters: [string, unknown][];
};
type QueryResult = { data: unknown; error: unknown };

function createClient(responder: (call: QueryCall) => QueryResult) {
  const calls: QueryCall[] = [];
  const from = (table: string) => ({
    select: (columns: string) => {
      const filters: [string, unknown][] = [];
      const query = {
        eq(column: string, value: unknown) {
          filters.push([column, value]);
          return query;
        },
        maybeSingle() {
          const call = { table, columns, filters: [...filters] };
          calls.push(call);
          return Promise.resolve(responder(call));
        },
      };
      return query;
    },
  });

  return {
    client: { from } as never,
    calls,
  };
}

function canonicalProfile(id = profileId) {
  return { id, slug: "herobrinesiva", display_name: "HerobrineSiva" };
}

describe("canonical profile resolver", () => {
  it("resolves the same database profile ID for public and owner paths", async () => {
    const mock = createClient((call) => {
      if (call.table === "profile_owners") {
        return { data: { profile_id: profileId }, error: null };
      }
      return { data: canonicalProfile(), error: null };
    });

    const [publicProfile, ownerProfile] = await Promise.all([
      resolveCanonicalProfile(mock.client, { requirePublic: true }),
      resolveOwnerCanonicalProfile(mock.client, ownerUserId),
    ]);

    expect(publicProfile).toEqual({ status: "ready", id: profileId });
    expect(ownerProfile).toEqual(publicProfile);
    expect(mock.calls).toContainEqual({
      table: "profiles",
      columns: "id,slug,display_name",
      filters: [
        ["slug", "herobrinesiva"],
        ["visibility", "public"],
        ["publication_state", "published"],
      ],
    });
  });

  it("returns missing when the canonical profile does not exist", async () => {
    const mock = createClient(() => ({ data: null, error: null }));
    await expect(
      resolveCanonicalProfile(mock.client, { requirePublic: false }),
    ).resolves.toEqual({ status: "missing" });
  });

  it("allows an edited non-empty display name for the canonical slug", async () => {
    const mock = createClient(() => ({
      data: { ...canonicalProfile(), display_name: "Sivasakthi Rajan S" },
      error: null,
    }));
    await expect(
      resolveCanonicalProfile(mock.client, { requirePublic: true }),
    ).resolves.toEqual({ status: "ready", id: profileId });
  });

  it("rejects a canonical slug whose display name is empty", async () => {
    const mock = createClient(() => ({
      data: { ...canonicalProfile(), display_name: "   " },
      error: null,
    }));
    await expect(
      resolveCanonicalProfile(mock.client, { requirePublic: true }),
    ).resolves.toEqual({ status: "mismatch" });
  });

  it("returns missing when the user has no profile-owner association", async () => {
    const mock = createClient((call) =>
      call.table === "profile_owners"
        ? { data: null, error: null }
        : { data: canonicalProfile(), error: null },
    );
    await expect(
      resolveOwnerCanonicalProfile(mock.client, ownerUserId),
    ).resolves.toEqual({ status: "missing" });
    expect(mock.calls).toHaveLength(1);
  });

  it("rejects an owner association pointing at a different profile", async () => {
    const mock = createClient((call) =>
      call.table === "profile_owners"
        ? { data: { profile_id: "different-profile-uuid" }, error: null }
        : { data: canonicalProfile(), error: null },
    );
    await expect(
      resolveOwnerCanonicalProfile(mock.client, ownerUserId),
    ).resolves.toEqual({ status: "conflict" });
  });
});

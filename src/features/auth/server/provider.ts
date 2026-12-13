import "server-only";
import type { AuthCredentials, AuthRole, AuthSession, AuthState } from "@/features/auth/types";
import {
  createSupabaseServerClient,
  getSupabaseAuthConfig,
} from "@/features/auth/server/supabase-server";
import { createOAuthCallbackUrl } from "@/features/auth/lib/public-origin";

export interface AuthProvider {
  getSession(): Promise<AuthSession | null>;
  signIn(credentials: AuthCredentials): Promise<AuthSession | null>;
  signInWithGoogle?(
    returnTo?: string,
    requestedOrigin?: string,
  ): Promise<string | null>;
  signOut(): Promise<void>;
  getDatabaseAccessToken?(session: AuthSession): Promise<string | null>;
  beginMfaEnrollment?(session: AuthSession): Promise<{ qrCode?: string; secret?: string; uri?: string } | null>;
  verifyMfa?(session: AuthSession, code: string): Promise<boolean>;
  verifyFreshMfa?(session: AuthSession, code: string): Promise<FreshMfaVerificationResult>;
}

export type FreshMfaVerificationResult =
  | { status: "verified" }
  | { status: "invalid" | "unavailable" | "error" };

class DatabaseRoleLookupError extends Error {
  constructor() {
    super("Could not verify the user's database role.");
    this.name = "DatabaseRoleLookupError";
  }
}

const realAuthProvider: AuthProvider = {
  async getSession(): Promise<AuthSession | null> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return null;
      }

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (
        sessionError ||
        !session?.expires_at ||
        session.user.id !== user.id ||
        session.expires_at * 1000 <= Date.now()
      ) {
        return null;
      }

      const expiresAt = new Date(session.expires_at * 1000).toISOString();

      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const currentLevel = aalData?.currentLevel;
      const aal = currentLevel === "aal2" ? 2 : 1;

      const amr: string[] = [];
      if (Array.isArray(aalData?.currentAuthenticationMethods)) {
        for (const method of aalData.currentAuthenticationMethods) {
          if (
            method &&
            typeof method === "object" &&
            "method" in method &&
            typeof (method as { method: unknown }).method === "string"
          ) {
            amr.push((method as { method: string }).method);
          }
        }
      }

      let userRow: { role: unknown; disabled_at: unknown } | null = null;

      try {
        const { data, error } = await supabase
          .from("users")
          .select("role, disabled_at")
          .eq("id", user.id)
          .maybeSingle();

        if (error) {
          throw new DatabaseRoleLookupError();
        }
        userRow = data;
      } catch (error) {
        if (error instanceof DatabaseRoleLookupError) {
          throw error;
        }
        throw new DatabaseRoleLookupError();
      }

      if (
        !userRow ||
        userRow.disabled_at !== null ||
        (userRow.role !== "owner" &&
          userRow.role !== "admin" &&
          userRow.role !== "visitor")
      ) {
        return null;
      }

      const role: AuthRole = userRow.role;
      const isOwnerAdmin = role === "owner" || role === "admin";
      const providerType =
        user.app_metadata?.provider === "google"
          ? "google"
          : user.app_metadata?.provider === "email"
            ? "email"
            : undefined;

      const mfaVerified = aal === 2;

      return {
        subject: user.id,
        role,
        expiresAt,
        provider: providerType,
        aal,
        amr,
        mfaRequired: isOwnerAdmin,
        mfaVerified,
      };
    } catch (error) {
      if (error instanceof DatabaseRoleLookupError) {
        throw error;
      }
      return null;
    }
  },

  async signIn(credentials: AuthCredentials): Promise<AuthSession | null> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });

    if (error || !data.user) {
      return null;
    }

    return await this.getSession();
  },

  async signInWithGoogle(
    returnTo?: string,
    requestedOrigin?: string,
  ): Promise<string | null> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      throw new Error("Google OAuth is not configured for this environment.");
    }

    const validatedReturnTo = returnTo?.startsWith("/") ? returnTo : "/admin";
    const redirectTo = createOAuthCallbackUrl(
      validatedReturnTo,
      requestedOrigin,
    );

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });

    if (error || !data.url) {
      return null;
    }

    return data.url;
  },

  async signOut(): Promise<void> {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  },

  async getDatabaseAccessToken(session: AuthSession): Promise<string | null> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    try {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!currentSession?.access_token) {
        return null;
      }

      if (currentSession.user.id !== session.subject) {
        return null;
      }

      return currentSession.access_token;
    } catch {
      return null;
    }
  },

  async beginMfaEnrollment(session: AuthSession): Promise<{ qrCode?: string; secret?: string; uri?: string } | null> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (!listError && factors?.all) {
        const hasVerified = factors.all.some(
          (f) => f.factor_type === "totp" && f.status === "verified",
        );
        if (hasVerified) {
          return null;
        }

        const unverified = factors.all.filter(
          (f) => f.factor_type === "totp" && f.status === "unverified",
        );
        for (const factor of unverified) {
          try {
            await supabase.auth.mfa.unenroll({ factorId: factor.id });
          } catch {
            // Ignore unenroll errors for stale unverified factors
          }
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        issuer: "HEROBRINE ARCHIVE",
        friendlyName: `owner-${session.subject.slice(0, 8)}`,
      });

      if (error || !data?.totp) {
        return null;
      }

      return {
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
        uri: data.totp.uri,
      };
    } catch {
      return null;
    }
  },

  async verifyMfa(_session: AuthSession, code: string): Promise<boolean> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return false;
    }

    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError || !factors?.all || factors.all.length === 0) {
        return false;
      }

      const verifiedFactor = factors.all.find(
        (f) => f.factor_type === "totp" && f.status === "verified",
      );
      const unverifiedFactor = factors.all.find(
        (f) => f.factor_type === "totp" && f.status === "unverified",
      );

      const factor = verifiedFactor || unverifiedFactor;
      if (!factor) {
        return false;
      }

      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: code.trim(),
      });

      return !error;
    } catch {
      return false;
    }
  },

  async verifyFreshMfa(
    session: AuthSession,
    code: string,
  ): Promise<FreshMfaVerificationResult> {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { status: "unavailable" };

    try {
      const { data: initialUserData, error: initialUserError } =
        await supabase.auth.getUser();
      const initialUser = initialUserData.user;
      if (initialUserError || !initialUser || initialUser.id !== session.subject) {
        return { status: "error" };
      }

      const { data: factors, error: factorError } =
        await supabase.auth.mfa.listFactors();
      if (factorError || !factors) return { status: "unavailable" };

      const verifiedTotp = factors.all.find(
        (factor) =>
          factor.factor_type === "totp" && factor.status === "verified",
      );
      if (!verifiedTotp) return { status: "unavailable" };

      const { data: verification, error: verificationError } =
        await supabase.auth.mfa.challengeAndVerify({
          factorId: verifiedTotp.id,
          code,
        });
      if (verificationError) {
        return {
          status: verificationError.status === 400 ? "invalid" : "unavailable",
        };
      }
      if (!verification?.user || verification.user.id !== initialUser.id) {
        return { status: "error" };
      }

      const { data: confirmedUserData, error: confirmedUserError } =
        await supabase.auth.getUser();
      if (
        confirmedUserError ||
        !confirmedUserData.user ||
        confirmedUserData.user.id !== initialUser.id
      ) {
        return { status: "error" };
      }

      const { data: assurance, error: assuranceError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || assurance.currentLevel !== "aal2") {
        return { status: "error" };
      }

      return { status: "verified" };
    } catch {
      return { status: "error" };
    }
  },
};

export function getAuthProvider(): AuthProvider | null {
  const config = getSupabaseAuthConfig();
  if (!config) {
    return null;
  }
  return realAuthProvider;
}

export async function getAuthState(): Promise<AuthState> {
  const provider = getAuthProvider();
  if (!provider) {
    return { status: "unavailable" };
  }

  try {
    const session = await provider.getSession();
    if (!session) {
      return { status: "unauthenticated" };
    }

    const isOwnerAdmin = session.role === "owner" || session.role === "admin";

    if (isOwnerAdmin && session.mfaVerified === false) {
      return { status: "mfa_required", session };
    }

    return { status: "authenticated", session };
  } catch {
    return { status: "error" };
  }
}

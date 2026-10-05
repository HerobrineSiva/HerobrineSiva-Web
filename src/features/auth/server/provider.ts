import "server-only";
import type { AuthCredentials, AuthSession, AuthState } from "@/features/auth/types";

type SupabaseOAuthConfig = {
  url: string;
  anonKey: string;
};

export interface AuthProvider {
  getSession(): Promise<AuthSession | null>;
  signIn(credentials: AuthCredentials): Promise<AuthSession | null>;
  signInWithGoogle?(returnTo?: string): Promise<string | null>;
  signOut(): Promise<void>;
  getDatabaseAccessToken?(session: AuthSession): Promise<string | null>;
  beginMfaEnrollment?(session: AuthSession): Promise<{ qrCode?: string; secret?: string; uri?: string } | null>;
  verifyMfa?(session: AuthSession, code: string): Promise<boolean>;
}

function getSupabaseConfig(): SupabaseOAuthConfig | null {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (!parsed.protocol.startsWith("http")) {
      return null;
    }
  } catch {
    return null;
  }

  return { url, anonKey };
}

function buildSupabaseProvider(): AuthProvider | null {
  const config = getSupabaseConfig();

  if (!config) {
    return null;
  }

  return {
    async getSession() {
      return null;
    },
    async signIn() {
      return null;
    },
    async signInWithGoogle() {
      throw new Error("Google OAuth is not configured for this environment.");
    },
    async signOut() {},
    async getDatabaseAccessToken() {
      return null;
    },
    async beginMfaEnrollment() {
      return null;
    },
    async verifyMfa() {
      return false;
    },
  };
}

const authProvider: AuthProvider | null = buildSupabaseProvider();

export function getAuthProvider() {
  return authProvider;
}

export async function getAuthState(): Promise<AuthState> {
  if (!authProvider) {
    return { status: "unavailable" };
  }

  try {
    const session = await authProvider.getSession();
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
import "server-only";
import type { AuthCredentials, AuthSession, AuthState } from "@/features/auth/types";

export interface AuthProvider {
  getSession(): Promise<AuthSession | null>;
  signIn(credentials: AuthCredentials): Promise<AuthSession | null>;
  signOut(): Promise<void>;
  getDatabaseAccessToken?(session: AuthSession): Promise<string | null>;
}

const authProvider: AuthProvider | null = null;

export function getAuthProvider() {
  return authProvider;
}

export async function getAuthState(): Promise<AuthState> {
  if (!authProvider) {
    return { status: "unavailable" };
  }

  try {
    const session = await authProvider.getSession();
    return session ? { status: "authenticated", session } : { status: "unauthenticated" };
  } catch {
    return { status: "error" };
  }
}
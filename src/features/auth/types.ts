export type AuthRole = "owner" | "admin" | "visitor";

export type AuthSession = {
  subject: string;
  role: AuthRole;
  expiresAt: string;
  provider?: "google" | "email" | "unconfigured";
  aal?: number;
  amr?: string[];
  mfaRequired?: boolean;
  mfaVerified?: boolean;
};

export type AuthState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "unauthenticated" }
  | { status: "mfa_required"; session: AuthSession }
  | { status: "authenticated"; session: AuthSession }
  | { status: "error" };

export type AuthCredentials = {
  email: string;
  password: string;
};

export type AuthMfaCode = {
  code: string;
};

export type AuthSignInState = {
  status:
    | "idle"
    | "invalid"
    | "unauthenticated"
    | "unavailable"
    | "error"
    | "forbidden"
    | "redirecting";
  fieldErrors?: Partial<Record<keyof AuthCredentials, string>>;
  message?: string;
};

export type AuthMfaState = {
  status: "idle" | "invalid" | "unavailable" | "error" | "success";
  fieldErrors?: Partial<Record<keyof AuthMfaCode, string>>;
  message?: string;
};
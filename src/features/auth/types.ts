export type AuthRole = "owner" | "admin" | "visitor";

export type AuthSession = {
  subject: string;
  role: AuthRole;
  expiresAt: string;
};

export type AuthState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "unauthenticated" }
  | { status: "authenticated"; session: AuthSession }
  | { status: "error" };

export type AuthCredentials = {
  email: string;
  password: string;
};

export type AuthSignInState = {
  status:
    | "idle"
    | "invalid"
    | "unauthenticated"
    | "unavailable"
    | "error"
    | "forbidden";
  fieldErrors?: Partial<Record<keyof AuthCredentials, string>>;
  message?: string;
};
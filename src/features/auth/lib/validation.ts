import type { AuthCredentials } from "@/features/auth/types";

export type CredentialsValidation =
  | { success: true; credentials: AuthCredentials }
  | {
      success: false;
      errors: Partial<Record<keyof AuthCredentials, string>>;
    };

export function validateCredentials(
  emailInput: unknown,
  passwordInput: unknown,
): CredentialsValidation {
  const email = typeof emailInput === "string" ? emailInput.trim() : "";
  const password = typeof passwordInput === "string" ? passwordInput : "";
  const errors: Partial<Record<keyof AuthCredentials, string>> = {};

  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!password || password.length > 1024) {
    errors.password = "Enter a password within the supported length.";
  }

  return Object.keys(errors).length > 0
    ? { success: false, errors }
    : { success: true, credentials: { email, password } };
}

export function validateMfaCode(codeInput: unknown):
  | { success: true; code: string }
  | { success: false; error: string } {
  const code = typeof codeInput === "string" ? codeInput.trim() : "";

  if (!/^\d{6}$/.test(code)) {
    return { success: false, error: "Enter a valid 6-digit code from your authenticator." };
  }

  return { success: true, code };
}
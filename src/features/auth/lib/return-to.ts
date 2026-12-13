const ADMIN_ROOT = "/admin";
const INTERNAL_ORIGIN = "https://archive.invalid";

export type SafeAdminReturnTo = {
  destination: string;
  valid: boolean;
};

export function validateSignInReturnTo(value: unknown): SafeAdminReturnTo {
  if (value === undefined || value === null || value === "") {
    return { destination: "/", valid: true };
  }

  if (value === "/") {
    return { destination: "/", valid: true };
  }

  const adminReturnTo = validateAdminReturnTo(value);
  return adminReturnTo.valid
    ? adminReturnTo
    : { destination: "/", valid: false };
}

export function validateAdminReturnTo(value: unknown): SafeAdminReturnTo {
  if (value === undefined || value === null || value === "") {
    return { destination: ADMIN_ROOT, valid: true };
  }

  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f]/.test(value)
  ) {
    return { destination: ADMIN_ROOT, valid: false };
  }

  try {
    const url = new URL(value, INTERNAL_ORIGIN);
    const isAdminPath =
      url.pathname === ADMIN_ROOT || url.pathname.startsWith(`${ADMIN_ROOT}/`);

    if (url.origin !== INTERNAL_ORIGIN || !isAdminPath) {
      return { destination: ADMIN_ROOT, valid: false };
    }

    return {
      destination: `${url.pathname}${url.search}${url.hash}`,
      valid: true,
    };
  } catch {
    return { destination: ADMIN_ROOT, valid: false };
  }
}
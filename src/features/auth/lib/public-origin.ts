export type PublicOriginEnvironment = {
  siteUrl?: string;
  allowedOrigins?: string;
  nodeEnv?: string;
};

const DEVELOPMENT_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://172.16.100.64:3000",
] as const;

function readEnvironment(): PublicOriginEnvironment {
  return {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    allowedOrigins: process.env.APP_ALLOWED_ORIGINS,
    nodeEnv: process.env.NODE_ENV,
  };
}

function parseOrigin(value: unknown, isProduction: boolean): string | null {
  if (typeof value !== "string" || value.trim() !== value || value.length === 0) {
    return null;
  }

  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

    if (
      url.username ||
      url.password ||
      (url.protocol !== "https:" && (isProduction || url.protocol !== "http:")) ||
      (url.pathname !== "" && url.pathname !== "/") ||
      url.search ||
      url.hash ||
      hostname === "0.0.0.0" ||
      hostname === "::" ||
      hostname === "0:0:0:0:0:0:0:0"
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function resolvePublicAppOrigin(
  requestedOrigin?: unknown,
  environment: PublicOriginEnvironment = readEnvironment(),
): string {
  const isProduction = environment.nodeEnv === "production";
  const configuredOrigin = parseOrigin(environment.siteUrl, isProduction);

  if (isProduction && !configuredOrigin) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid HTTPS application origin.");
  }

  const canonicalOrigin = configuredOrigin ?? "http://localhost:3000";
  const additionalOrigins = (environment.allowedOrigins ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => parseOrigin(origin, isProduction));

  if (additionalOrigins.some((origin) => origin === null)) {
    throw new Error("APP_ALLOWED_ORIGINS must contain valid exact application origins.");
  }

  const allowedOrigins = new Set<string>([
    canonicalOrigin,
    ...additionalOrigins.filter((origin): origin is string => origin !== null),
    ...(isProduction ? [] : DEVELOPMENT_ORIGINS),
  ]);
  const requested = parseOrigin(requestedOrigin, isProduction);

  return requested && allowedOrigins.has(requested)
    ? requested
    : canonicalOrigin;
}

export function createOAuthCallbackUrl(
  returnTo: string,
  requestedOrigin?: unknown,
  environment?: PublicOriginEnvironment,
): string {
  const appOrigin = resolvePublicAppOrigin(requestedOrigin, environment);
  const callbackUrl = new URL("/auth/callback", appOrigin);
  callbackUrl.searchParams.set("returnTo", returnTo);
  callbackUrl.searchParams.set("appOrigin", appOrigin);
  return callbackUrl.toString();
}

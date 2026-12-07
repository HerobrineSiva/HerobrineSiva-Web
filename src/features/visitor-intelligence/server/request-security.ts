import type { NextRequest } from "next/server";

function parseOriginUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getConfiguredSiteOrigin(): URL | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return null;
  return parseOriginUrl(configured);
}

export function getTrustedSiteHostname(request: NextRequest): string | null {
  const configured = getConfiguredSiteOrigin();
  if (configured) {
    return configured.hostname.toLowerCase();
  }
  try {
    return new URL(request.url).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite && fetchSite !== "same-origin") {
    return false;
  }

  const parsedOrigin = parseOriginUrl(origin);
  if (!parsedOrigin) {
    return false;
  }

  const configuredRaw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredRaw) {
    const configuredOrigin = parseOriginUrl(configuredRaw);
    if (!configuredOrigin) {
      return false;
    }
    return (
      parsedOrigin.protocol === configuredOrigin.protocol &&
      parsedOrigin.host.toLowerCase() === configuredOrigin.host.toLowerCase()
    );
  }

  try {
    const requestUrl = new URL(request.url);
    if (requestUrl.protocol !== "http:" && requestUrl.protocol !== "https:") {
      return false;
    }
    const hostHeader = request.headers.get("host");
    if (
      hostHeader &&
      hostHeader.trim().toLowerCase() !== requestUrl.host.toLowerCase()
    ) {
      return false;
    }
    return (
      parsedOrigin.protocol === requestUrl.protocol &&
      parsedOrigin.host.toLowerCase() === requestUrl.host.toLowerCase()
    );
  } catch {
    return false;
  }
}

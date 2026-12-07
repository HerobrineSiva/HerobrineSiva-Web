export type VisitorDeviceCategory = "desktop" | "mobile" | "tablet";

export type VisitorClientMetadata = {
  browserName: string;
  browserVersion: string | null;
  operatingSystem: string;
  deviceCategory: VisitorDeviceCategory;
};

function majorVersion(match: RegExpMatchArray | null): string | null {
  return match?.[1]?.split(".")[0]?.slice(0, 12) ?? null;
}

export function parseVisitorUserAgent(userAgent: string): VisitorClientMetadata {
  let browserName = "Other";
  let browserVersion: string | null = null;
  if (/Edg\//i.test(userAgent)) {
    browserName = "Edge";
    browserVersion = majorVersion(userAgent.match(/Edg\/([\d.]+)/i));
  } else if (/OPR\//i.test(userAgent)) {
    browserName = "Opera";
    browserVersion = majorVersion(userAgent.match(/OPR\/([\d.]+)/i));
  } else if (/Firefox\//i.test(userAgent)) {
    browserName = "Firefox";
    browserVersion = majorVersion(userAgent.match(/Firefox\/([\d.]+)/i));
  } else if (/CriOS\//i.test(userAgent)) {
    browserName = "Chrome";
    browserVersion = majorVersion(userAgent.match(/CriOS\/([\d.]+)/i));
  } else if (/Chrome\//i.test(userAgent)) {
    browserName = "Chrome";
    browserVersion = majorVersion(userAgent.match(/Chrome\/([\d.]+)/i));
  } else if (/Safari\//i.test(userAgent)) {
    browserName = "Safari";
    browserVersion = majorVersion(userAgent.match(/Version\/([\d.]+)/i));
  }

  let operatingSystem = "Other";
  if (/Android/i.test(userAgent)) operatingSystem = "Android";
  else if (/iPhone|iPad|iPod/i.test(userAgent)) operatingSystem = "iOS";
  else if (/Windows/i.test(userAgent)) operatingSystem = "Windows";
  else if (/Macintosh|Mac OS X/i.test(userAgent)) operatingSystem = "macOS";
  else if (/Linux/i.test(userAgent)) operatingSystem = "Linux";

  const deviceCategory: VisitorDeviceCategory =
    /iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)
      ? "tablet"
      : /Mobi|iPhone|iPod|Android/i.test(userAgent)
        ? "mobile"
        : "desktop";

  return { browserName, browserVersion, operatingSystem, deviceCategory };
}

function normalizeHostname(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = trimmed.includes("://")
      ? new URL(trimmed)
      : new URL(`http://${trimmed}`);
    const normalized = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    return normalized || null;
  } catch {
    return null;
  }
}

export function getReferrerSource(
  referrer: string | null,
  siteHost: string | null,
): string | null {
  if (!referrer) return null;
  try {
    const parsed = new URL(referrer);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    const normalizedSiteHost = normalizeHostname(siteHost);
    if (!host || (normalizedSiteHost && host === normalizedSiteHost)) {
      return null;
    }
    return host.slice(0, 253);
  } catch {
    return null;
  }
}

export { resolveTrackablePage } from "@/features/visitor-intelligence/routes";

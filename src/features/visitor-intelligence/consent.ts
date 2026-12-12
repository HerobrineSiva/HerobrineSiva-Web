export type VisitorConsent = "accepted" | "declined" | null;

const consentListeners = new Set<() => void>();

export function readVisitorConsent(): VisitorConsent {
  if (typeof document === "undefined") {
    return null;
  }

  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("visitor_analytics_consent="));
  const value = entry?.split("=")[1];
  return value === "accepted" || value === "declined" ? value : null;
}

export function subscribeToVisitorConsent(listener: () => void) {
  consentListeners.add(listener);
  return () => consentListeners.delete(listener);
}

export function getServerVisitorConsent(): VisitorConsent {
  return null;
}

export function storeVisitorConsent(consent: Exclude<VisitorConsent, null>) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }

  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `visitor_analytics_consent=${consent}; Max-Age=15552000; Path=/; SameSite=Lax${secure}`;
  consentListeners.forEach((listener) => listener());
}

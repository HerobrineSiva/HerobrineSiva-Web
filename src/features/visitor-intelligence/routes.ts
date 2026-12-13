export type TrackablePage = {
  path: string;
  title: string;
};

const STATIC_PUBLIC_ROUTES: Readonly<Record<string, string>> = {
  "/": "Home",
  "/achievements": "Achievements",
  "/certificates": "Certificates",
  "/hall-of-fame": "Hall of Fame",
  "/knowledge": "Knowledge",
  "/privacy": "Privacy",
  "/profile": "Profile",
  "/projects": "Projects",
  "/skills": "Skills",
};

const DYNAMIC_PUBLIC_ROUTES = [
  {
    pattern: /^\/achievements\/[a-z0-9][a-z0-9_-]{0,99}$/i,
    path: "/achievements/[achievement]",
    title: "Achievement details",
  },
  {
    pattern: /^\/certificates\/[a-z0-9][a-z0-9_-]{0,99}$/i,
    path: "/certificates/[certificate]",
    title: "Certificate details",
  },
  {
    pattern: /^\/knowledge\/[a-z0-9][a-z0-9_-]{0,99}$/i,
    path: "/knowledge/[article]",
    title: "Knowledge article",
  },
  {
    pattern: /^\/projects\/[a-z0-9][a-z0-9_-]{0,99}$/i,
    path: "/projects/[project]",
    title: "Project details",
  },
  {
    pattern: /^\/skills\/[a-z0-9][a-z0-9_-]{0,99}$/i,
    path: "/skills/[skill]",
    title: "Skill details",
  },
] as const;

function sanitizePageTitle(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80);
}

export function resolveTrackablePage(path: unknown): TrackablePage | null {
  if (
    typeof path !== "string" ||
    path.length > 2048 ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("?") ||
    path.includes("#") ||
    path.includes("\\") ||
    /[\u0000-\u001f]/.test(path)
  ) {
    return null;
  }

  const normalizedPath = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const staticTitle = STATIC_PUBLIC_ROUTES[normalizedPath];
  if (staticTitle) {
    return {
      path: normalizedPath,
      title: sanitizePageTitle(staticTitle),
    };
  }

  const routeTemplate = DYNAMIC_PUBLIC_ROUTES.find(
    ({ path: templatePath }) => templatePath === normalizedPath,
  );
  if (routeTemplate) {
    return {
      path: routeTemplate.path,
      title: sanitizePageTitle(routeTemplate.title),
    };
  }

  const dynamicRoute = DYNAMIC_PUBLIC_ROUTES.find(({ pattern }) =>
    pattern.test(normalizedPath),
  );
  return dynamicRoute
    ? {
        path: dynamicRoute.path,
        title: sanitizePageTitle(dynamicRoute.title),
      }
    : null;
}

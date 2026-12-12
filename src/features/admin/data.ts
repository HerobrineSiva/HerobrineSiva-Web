import { adminHomeHref } from "@/lib/archive-navigation";

export type AdminNavigationLink = {
  href: string;
  label: string;
};

export type AdminNavigationGroup = {
  title: string;
  items: readonly AdminNavigationLink[];
};

export const adminDashboardLink = {
  href: adminHomeHref,
  label: "Dashboard",
} as const;

export const adminNavigationGroups: readonly AdminNavigationGroup[] = [
  {
    title: "ARCHIVE",
    items: [
      adminDashboardLink,
      { href: "/admin/achievements", label: "Achievements" },
      { href: "/admin/certificates", label: "Certificates" },
      { href: "/admin/hall-of-fame", label: "Hall of Fame" },
      { href: "/admin/knowledge", label: "Knowledge" },
      { href: "/admin/media", label: "Media Library" },
      { href: "/admin/projects", label: "Projects" },
      { href: "/admin/skills", label: "Skills" },
    ],
  },
  {
    title: "IDENTITY",
    items: [
      { href: "/admin/identity", label: "Identity Studio" },
      { href: "/admin/socials", label: "Socials" },
    ],
  },
  {
    title: "COMMUNITY",
    items: [{ href: "/admin/guestbook", label: "Visitor Intelligence" }],
  },
] as const;

export const adminHealthChecks = [
  {
    title: "Achievements missing evidence",
    state: "monitoring",
    detail: "No evidence checks are available until live content is loaded.",
  },
  {
    title: "Certificates missing verification",
    state: "monitoring",
    detail: "Verification workflow is ready for future certificate review.",
  },
  {
    title: "Projects missing screenshots",
    state: "monitoring",
    detail: "Image requirements are prepared for the next module build.",
  },
  {
    title: "Incomplete drafts",
    state: "monitoring",
    detail: "Draft warnings will appear once content is created.",
  },
] as const;

export const adminModuleTitles: Record<string, string> = {
  achievements: "Achievements",
  certificates: "Certificates",
  "hall-of-fame": "Hall of Fame",
  knowledge: "Knowledge Studio",
  media: "Media Library",
  projects: "Projects",
  skills: "Skills",
  identity: "Identity Studio",
  socials: "Socials",
  guestbook: "Visitor Intelligence",
};

export const archiveSections = [
  { slug: "hall-of-fame", label: "HALL OF FAME" },
  { slug: "projects", label: "PROJECTS" },
  { slug: "skills", label: "SKILLS" },
  { slug: "achievements", label: "ACHIEVEMENTS" },
  { slug: "certificates", label: "CERTIFICATES" },
  { slug: "knowledge", label: "KNOWLEDGE" },
  { slug: "profile", label: "PROFILE" },
] as const;

export const adminHomeHref = "/admin";

export const archiveNavigation = [
  { href: "/", label: "HOME" },
  ...archiveSections.map(({ slug, label }) => ({ href: `/${slug}`, label })),
  { href: adminHomeHref, label: "OWNER ACCESS" },
];
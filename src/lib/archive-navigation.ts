export const archiveSections = [
  { slug: "hall-of-fame", label: "HALL OF FAME" },
  { slug: "journey", label: "JOURNEY" },
  { slug: "build", label: "BUILD" },
  { slug: "projects", label: "PROJECTS" },
  { slug: "skills", label: "SKILLS" },
  { slug: "achievements", label: "ACHIEVEMENTS" },
  { slug: "certificates", label: "CERTIFICATES" },
  { slug: "knowledge", label: "KNOWLEDGE" },
  { slug: "missions", label: "MISSIONS" },
  { slug: "resume-lab", label: "RESUME LAB" },
  { slug: "statistics", label: "STATISTICS" },
  { slug: "profile", label: "PROFILE" },
  { slug: "guestbook", label: "GUESTBOOK" },
] as const;

export const archiveNavigation = [
  { href: "/", label: "HOME" },
  ...archiveSections.map(({ slug, label }) => ({ href: `/${slug}`, label })),
  { href: "/admin", label: "OWNER ACCESS" },
];
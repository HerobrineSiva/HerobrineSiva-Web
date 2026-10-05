export const adminNavigationGroups = [
  {
    title: "ARCHIVE",
    items: [
      { href: "/admin/achievements", label: "Achievements" },
      { href: "/admin/certificates", label: "Certificates" },
      { href: "/admin/projects", label: "Projects" },
      { href: "/admin/skills", label: "Skills" },
    ],
  },
  {
    title: "JOURNEY",
    items: [
      { href: "/admin/missions", label: "Missions" },
      { href: "/admin/learning", label: "Learning" },
      { href: "/admin/timeline", label: "Timeline" },
    ],
  },
  {
    title: "RESUME",
    items: [{ href: "/admin/resume", label: "Resume Versions" }],
  },
  {
    title: "IDENTITY",
    items: [
      { href: "/admin/identity", label: "Identity" },
      { href: "/admin/socials", label: "Socials" },
    ],
  },
  {
    title: "COMMUNITY",
    items: [{ href: "/admin/guestbook", label: "Guestbook" }],
  },
  {
    title: "SYSTEM",
    items: [
      { href: "/admin/settings", label: "Settings" },
      { href: "/admin/activity", label: "Activity" },
    ],
  },
] as const;

export const adminOverviewStats = [
  { label: "Achievements", value: 0, detail: "No achievements yet. Begin your legacy." },
  { label: "Certificates", value: 0, detail: "No credentials recorded yet." },
  { label: "Projects", value: 0, detail: "No build log entries yet." },
  { label: "Skills", value: 0, detail: "No capabilities listed yet." },
  { label: "Missions", value: 0, detail: "No mission records yet." },
  { label: "Learning", value: 0, detail: "No learning notes yet." },
  { label: "Timeline", value: 0, detail: "No timeline events yet." },
  { label: "Resume", value: 0, detail: "No resume versions yet." },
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
    title: "Resume needs update",
    state: "monitoring",
    detail: "Resume review workflow is waiting for the first published version.",
  },
  {
    title: "Incomplete drafts",
    state: "monitoring",
    detail: "Draft warnings will appear once content is created.",
  },
] as const;

export const adminQuickActions = [
  { label: "Add Achievement", status: "coming soon" },
  { label: "Add Project", status: "coming soon" },
  { label: "Add Certificate", status: "coming soon" },
  { label: "Add Skill", status: "coming soon" },
  { label: "Add Mission", status: "coming soon" },
  { label: "Review Drafts", status: "coming soon" },
] as const;

export const adminModuleTitles: Record<string, string> = {
  achievements: "Achievements",
  certificates: "Certificates",
  projects: "Projects",
  skills: "Skills",
  missions: "Missions",
  learning: "Learning",
  timeline: "Timeline",
  resume: "Resume Versions",
  identity: "Identity",
  socials: "Socials",
  guestbook: "Guestbook",
  settings: "Settings",
  activity: "Activity",
};

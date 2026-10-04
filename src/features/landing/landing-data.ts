export const journeyStages = [
  {
    title: "Learn",
    description: "A place for skills and ideas as they are explored.",
  },
  {
    title: "Build",
    description: "A place for projects when they are ready to be documented.",
  },
  {
    title: "Record",
    description: "A place for verified progress as it happens.",
  },
] as const;

export const homepagePreviewAreas = [
  {
    slug: "projects",
    label: "Projects",
    description: "A growing collection of things built, explored, and learned.",
    status: "COLLECTION OPEN",
    actionLabel: "Explore projects",
  },
  {
    slug: "skills",
    label: "Skills",
    description: "A structured record of tools and techniques as they develop.",
    status: "IN PREPARATION",
    actionLabel: "Open placeholder",
  },
  {
    slug: "achievements",
    label: "Achievements",
    description: "Only verified milestones will appear in this archive.",
    status: "IN PREPARATION",
    actionLabel: "Open placeholder",
  },
  {
    slug: "certificates",
    label: "Certificates",
    description: "Credentials will appear here when earned and documented.",
    status: "IN PREPARATION",
    actionLabel: "Open placeholder",
  },
] as const;
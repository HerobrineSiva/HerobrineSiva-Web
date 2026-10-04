export type CertificateStatus =
  | "Draft"
  | "Pending verification"
  | "Verified";

export type CertificateVisibility = "Public" | "Private" | "Unlisted";

export type CertificateRelation = {
  id: string;
  label: string;
  href: string;
};

export type CertificateMediaReference = {
  src: string;
  alt: string;
  mediaType: "Image" | "Document";
};

export type Certificate = {
  id: string;
  slug: string;
  title: string;
  organization: string;
  date: string | null;
  description: string;
  credentialId: string | null;
  certificateUrl: string | null;
  media: CertificateMediaReference | null;
  relatedAchievements: readonly CertificateRelation[];
  relatedSkills: readonly CertificateRelation[];
  relatedProjects: readonly CertificateRelation[];
  tags: readonly string[];
  visibility: CertificateVisibility;
  featured: boolean;
  status: CertificateStatus;
};

export type CertificateArchiveState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error"; message: string }
  | { status: "success"; records: readonly Certificate[] };
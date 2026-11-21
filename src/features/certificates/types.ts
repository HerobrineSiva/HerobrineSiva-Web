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
  filename: string;
};

export type Certificate = {
  id: string;
  slug: string;
  title: string;
  issuer: string;
  issued_on: string | null;
  year: number | null;
  description: string;
  media: CertificateMediaReference | null;
  supportingEvidence: readonly CertificateMediaReference[];
  relatedAchievements: readonly CertificateRelation[];
  relatedSkills: readonly CertificateRelation[];
  relatedProjects: readonly CertificateRelation[];
  visibility: CertificateVisibility;
  featured: boolean;
  status: CertificateStatus;
};

export type CertificateArchiveState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error"; message: string }
  | { status: "success"; records: readonly Certificate[] };

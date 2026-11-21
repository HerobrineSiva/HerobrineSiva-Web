import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Certificate } from "@/features/certificates/types";
import { CertificateDetail } from "@/features/certificates/components/certificate-detail";

vi.mock("next/image", () => ({
  default: ({
    fill: _fill,
    unoptimized: _unoptimized,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & {
    fill?: boolean;
    unoptimized?: boolean;
  }) => <img {...props} />,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const fullCertificate: Certificate = {
  id: "certificate-1",
  slug: "aws-architect",
  title: "AWS Certified Solutions Architect",
  issuer: "Amazon Web Services",
  issued_on: "2026-01-15",
  year: 2026,
  description: "Comprehensive cloud architecture validation and credential.",
  visibility: "Public",
  featured: true,
  status: "Verified",
  media: {
    src: "https://signed.test/primary.png",
    alt: "AWS certificate badge",
    mediaType: "Image",
    filename: "primary.png",
  },
  supportingEvidence: [
    {
      src: "https://signed.test/transcript.pdf",
      alt: "Official transcript",
      mediaType: "Document",
      filename: "transcript.pdf",
    },
    {
      src: "https://signed.test/badge-scan.png",
      alt: "Scanned credential badge",
      mediaType: "Image",
      filename: "badge-scan.png",
    },
  ],
  relatedAchievements: [
    { id: "achievement-1", label: "Cloud Architecture Award", href: "/achievements/cloud-award" },
  ],
  relatedSkills: [
    { id: "skill-1", label: "Cloud Systems", href: "/skills/cloud-systems" },
  ],
  relatedProjects: [
    { id: "project-1", label: "Legacy Archive Platform", href: "/projects/archive-platform" },
  ],
};

describe("CertificateDetail Component", () => {
  it("renders core certificate information, header metadata, and back link", () => {
    render(<CertificateDetail certificate={fullCertificate} />);

    expect(screen.getByRole("link", { name: /all certificates/i })).toHaveAttribute("href", "/certificates");
    expect(screen.getByRole("heading", { level: 1, name: "AWS Certified Solutions Architect" })).toBeInTheDocument();
    expect(screen.getByText("Amazon Web Services")).toBeInTheDocument();
    expect(screen.getByText("Comprehensive cloud architecture validation and credential.")).toBeInTheDocument();

    expect(screen.getByText("CERTIFICATE / VERIFIED")).toBeInTheDocument();
    expect(screen.getByText("Issued")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
  });

  it("renders primary image when media type is Image", () => {
    render(<CertificateDetail certificate={fullCertificate} />);
    const primaryImg = screen.getByRole("img", { name: "AWS certificate badge" });
    expect(primaryImg).toBeInTheDocument();
    expect(primaryImg).toHaveAttribute("src", "https://signed.test/primary.png");
  });

  it("renders accessible iframe and direct download link when primary media is a PDF Document", () => {
    const pdfCertificate: Certificate = {
      ...fullCertificate,
      media: {
        src: "https://signed.test/primary.pdf",
        alt: "PDF Credential",
        mediaType: "Document",
        filename: "primary.pdf",
      },
    };

    render(<CertificateDetail certificate={pdfCertificate} />);

    const iframe = screen.getByTitle("AWS Certified Solutions Architect PDF document");
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute("src", "https://signed.test/primary.pdf");

    const downloadLink = screen.getByRole("link", { name: "Open or download primary.pdf" });
    expect(downloadLink).toHaveAttribute("href", "https://signed.test/primary.pdf");
    expect(downloadLink).toHaveAttribute("target", "_blank");
    expect(downloadLink).toHaveAttribute("rel", "noreferrer");
  });

  it("renders placeholder when no primary document is attached", () => {
    render(<CertificateDetail certificate={{ ...fullCertificate, media: null }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByTitle(/PDF document/i)).not.toBeInTheDocument();
    expect(
      screen.getByText("No primary document has been archived for this certificate."),
    ).toBeInTheDocument();
  });

  it("renders supporting evidence documents and images with accessible links", () => {
    render(<CertificateDetail certificate={fullCertificate} />);

    expect(screen.getByRole("heading", { level: 2, name: "Supporting evidence" })).toBeInTheDocument();

    const pdfLink = screen.getByRole("link", { name: "Open PDF: transcript.pdf" });
    expect(pdfLink).toHaveAttribute("href", "https://signed.test/transcript.pdf");
    expect(pdfLink).toHaveAttribute("target", "_blank");

    const imgLink = screen.getByRole("link", { name: "View image: badge-scan.png" });
    expect(imgLink).toHaveAttribute("href", "https://signed.test/badge-scan.png");
    expect(imgLink).toHaveAttribute("target", "_blank");
  });

  it("renders connected record links for achievements, skills, and projects", () => {
    render(<CertificateDetail certificate={fullCertificate} />);

    expect(screen.getByRole("heading", { level: 2, name: "Related achievements" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cloud Architecture Award" })).toHaveAttribute(
      "href",
      "/achievements/cloud-award",
    );

    expect(screen.getByRole("heading", { level: 2, name: "Related skills" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cloud Systems" })).toHaveAttribute(
      "href",
      "/skills/cloud-systems",
    );

    expect(screen.getByRole("heading", { level: 2, name: "Related projects" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Legacy Archive Platform" })).toHaveAttribute(
      "href",
      "/projects/archive-platform",
    );
  });

  it("safely omits optional sections when evidence or relationships are absent", () => {
    const minimalCertificate: Certificate = {
      ...fullCertificate,
      issued_on: null,
      year: null,
      media: null,
      supportingEvidence: [],
      relatedAchievements: [],
      relatedSkills: [],
      relatedProjects: [],
    };

    render(<CertificateDetail certificate={minimalCertificate} />);

    expect(screen.queryByText("Issued")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Supporting evidence" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Related achievements" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Related skills" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Related projects" })).not.toBeInTheDocument();
    expect(screen.queryByText("CONNECTED RECORDS")).not.toBeInTheDocument();
  });

  it("never exposes private metadata or notes in public detail view", () => {
    const dangerousCertificate = {
      ...fullCertificate,
      credential_reference: "SUPER-SECRET-REF-007",
      private_notes: "PRIVATE-AUDIT-NOTES-RESTRICTED",
    } as unknown as Certificate;

    render(<CertificateDetail certificate={dangerousCertificate} />);
    expect(screen.queryByText(/SUPER-SECRET-REF-007/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/PRIVATE-AUDIT-NOTES-RESTRICTED/i)).not.toBeInTheDocument();
  });
});

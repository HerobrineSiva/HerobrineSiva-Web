import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Certificate } from "@/features/certificates/types";
import { CertificateCard } from "@/features/certificates/components/certificate-card";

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

const baseCertificate: Certificate = {
  id: "certificate-1",
  slug: "aws-architect",
  title: "AWS Solutions Architect",
  issuer: "Amazon Web Services",
  issued_on: "2026-01-15",
  year: 2026,
  description: "A verified cloud architecture credential.",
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
      src: "https://signed.test/evidence.pdf",
      alt: "Evidence PDF",
      mediaType: "Document",
      filename: "evidence.pdf",
    },
  ],
  relatedAchievements: [
    { id: "achievement-1", label: "Cloud award", href: "/achievements/cloud-award" },
  ],
  relatedSkills: [
    { id: "skill-1", label: "Architecture", href: "/skills/architecture" },
  ],
  relatedProjects: [
    { id: "project-1", label: "Museum", href: "/projects/museum" },
  ],
};

describe("CertificateCard Component", () => {
  it("renders certificate title, issuer, description, category code, and status", () => {
    render(<CertificateCard certificate={baseCertificate} />);

    const heading = screen.getByRole("heading", { level: 2, name: "AWS Solutions Architect" });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveAttribute("id", "certificate-aws-architect-title");

    const article = screen.getByRole("article");
    expect(article).toHaveAttribute("aria-labelledby", "certificate-aws-architect-title");

    expect(screen.getByText("Amazon Web Services")).toBeInTheDocument();
    expect(screen.getByText("A verified cloud architecture credential.")).toBeInTheDocument();
    expect(screen.getByText("CERTIFICATE / RECORD")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
  });

  it("renders formatted issue date when present and omits date section when null", () => {
    const { rerender } = render(<CertificateCard certificate={baseCertificate} />);
    expect(screen.getByText("Issued")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();

    rerender(<CertificateCard certificate={{ ...baseCertificate, issued_on: null, year: null }} />);
    expect(screen.queryByText("Issued")).not.toBeInTheDocument();
    expect(screen.queryByText("Jan 15, 2026")).not.toBeInTheDocument();
  });

  it("handles unparseable or edge-case date strings gracefully without throwing", () => {
    render(<CertificateCard certificate={{ ...baseCertificate, issued_on: "invalid-date" }} />);
    expect(screen.getByText("Issued")).toBeInTheDocument();
    expect(screen.getByText("invalid-date")).toBeInTheDocument();
  });

  it("renders primary image with correct src, alt, and unoptimized attributes", () => {
    render(<CertificateCard certificate={baseCertificate} />);
    const image = screen.getByRole("img", { name: "AWS certificate badge" });
    expect(image).toBeInTheDocument();
    expect(image).toHaveAttribute("src", "https://signed.test/primary.png");
  });

  it("renders a PDF seal indicator when primary media is a document", () => {
    const pdfCertificate: Certificate = {
      ...baseCertificate,
      media: {
        src: "https://signed.test/certificate.pdf",
        alt: "PDF Document",
        mediaType: "Document",
        filename: "certificate.pdf",
      },
    };

    render(<CertificateCard certificate={pdfCertificate} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    const pdfSeal = screen.getByLabelText("PDF certificate document");
    expect(pdfSeal).toBeInTheDocument();
    expect(pdfSeal).toHaveTextContent("PDF");
    expect(pdfSeal).toHaveTextContent("CERTIFICATE DOCUMENT");
  });

  it("renders archive artifact fallback seal when media is null", () => {
    render(<CertificateCard certificate={{ ...baseCertificate, media: null }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("PDF certificate document")).not.toBeInTheDocument();
    expect(screen.getByText("ARCHIVE ARTIFACT")).toBeInTheDocument();
    expect(screen.getByText("C")).toBeInTheDocument();
  });

  it("renders FEATURED badge when certificate is featured and omits it when not", () => {
    const { rerender } = render(<CertificateCard certificate={{ ...baseCertificate, featured: true }} />);
    expect(screen.getByText("FEATURED")).toBeInTheDocument();

    rerender(<CertificateCard certificate={{ ...baseCertificate, featured: false }} />);
    expect(screen.queryByText("FEATURED")).not.toBeInTheDocument();
  });

  it("provides accessible navigation link to the certificate detail page", () => {
    render(<CertificateCard certificate={baseCertificate} />);
    const link = screen.getByRole("link", { name: /view certificate record/i });
    expect(link).toHaveAttribute("href", "/certificates/aws-architect");
  });

  it("never exposes private metadata or credential references in public markup", () => {
    const dangerousCertificate = {
      ...baseCertificate,
      credential_reference: "SECRET-CREDENTIAL-REF-998811",
      private_notes: "TOP-SECRET-ADMIN-NOTES",
      credentialId: "LEAKED-CREDENTIAL-ID",
    } as unknown as Certificate;

    render(<CertificateCard certificate={dangerousCertificate} />);
    expect(screen.queryByText(/SECRET-CREDENTIAL-REF/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TOP-SECRET-ADMIN-NOTES/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/LEAKED-CREDENTIAL-ID/i)).not.toBeInTheDocument();
  });
});

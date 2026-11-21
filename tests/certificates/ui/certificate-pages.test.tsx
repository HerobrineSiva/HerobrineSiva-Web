import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

const collaborators = vi.hoisted(() => ({
  archive: vi.fn(),
  detail: vi.fn(),
  admin: vi.fn(),
  notFound: vi.fn(),
}));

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

vi.mock("next/navigation", () => ({
  notFound: collaborators.notFound,
}));

vi.mock("@/features/certificates/data/certificates", () => ({
  getCertificateArchiveState: collaborators.archive,
  getCertificateDetail: collaborators.detail,
}));

vi.mock("@/features/certificates/server/admin-repository", () => ({
  getAdminCertificateData: collaborators.admin,
}));

vi.mock("@/features/certificates/components/certificate-manager", () => ({
  CertificateManager: ({
    data,
    initialEditId,
  }: {
    data: { records: unknown[] };
    initialEditId?: string;
  }) => (
    <div data-testid="certificate-manager-stub">
      <span>Admin Manager Active</span>
      <span>Records: {data.records.length}</span>
      {initialEditId && <span>Editing: {initialEditId}</span>}
    </div>
  ),
}));

import CertificatesPage, { metadata as publicMetadata } from "@/app/certificates/page";
import CertificatePage, { generateMetadata as generateDetailMetadata } from "@/app/certificates/[slug]/page";
import AdminCertificatesPage from "@/app/admin/certificates/page";
import { CertificateArchive } from "@/features/certificates/components/certificate-archive";
import type { Certificate } from "@/features/certificates/types";

const sampleCertificate: Certificate = {
  id: "cert-1",
  slug: "aws-architect",
  title: "AWS Solutions Architect",
  issuer: "Amazon Web Services",
  issued_on: "2026-01-15",
  year: 2026,
  description: "Verified public architectural credential.",
  visibility: "Public",
  featured: true,
  status: "Verified",
  media: null,
  supportingEvidence: [],
  relatedAchievements: [],
  relatedSkills: [],
  relatedProjects: [],
};

describe("Certificate Museum Public & Admin Pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Public Certificate Listing Page (app/certificates/page.tsx)", () => {
    it("defines correct metadata and renders the CertificateArchive server component", () => {
      expect(publicMetadata.title).toBe("Certificates — HEROBRINE — THE LEGACY ARCHIVE");
      expect(publicMetadata.description).toMatch(/verified archive of certificates/i);

      const pageElement = CertificatesPage();
      expect(pageElement.type).toBe(CertificateArchive);
    });

    it("renders the archive list when database query succeeds with records", async () => {
      collaborators.archive.mockResolvedValueOnce({
        status: "success",
        records: [sampleCertificate],
      });

      render(await CertificateArchive());

      expect(screen.getByRole("heading", { level: 1, name: "Certificates" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 2, name: "Credential archive" })).toBeInTheDocument();
      expect(screen.getByText("Only verified, public records are shown.")).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 2, name: "AWS Solutions Architect" })).toBeInTheDocument();
    });

    it("renders empty state when no certificates are recorded", async () => {
      collaborators.archive.mockResolvedValueOnce({ status: "empty" });

      render(await CertificateArchive());

      expect(
        screen.getByRole("heading", { level: 2, name: "No certificates recorded yet." }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Verified credentials will appear here/i)).toBeInTheDocument();
    });

    it("renders an accessible alert message when database query fails", async () => {
      collaborators.archive.mockResolvedValueOnce({
        status: "error",
        message: "The certificate archive is temporarily unavailable.",
      });

      render(await CertificateArchive());

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("The certificate archive is temporarily unavailable.");
    });

    it("renders a loading message when status is loading", async () => {
      collaborators.archive.mockResolvedValueOnce({ status: "loading" });

      render(await CertificateArchive());

      const statusMsg = screen.getByRole("status");
      expect(statusMsg).toHaveTextContent("Loading the certificate archive...");
    });
  });

  describe("Public Certificate Detail Page (app/certificates/[slug]/page.tsx)", () => {
    it("renders certificate detail component when slug matches a verified public record", async () => {
      collaborators.detail.mockResolvedValueOnce({
        status: "ready",
        certificate: sampleCertificate,
      });

      render(
        await CertificatePage({
          params: Promise.resolve({ slug: "aws-architect" }),
          searchParams: Promise.resolve({}),
        }),
      );

      expect(screen.getByRole("heading", { level: 1, name: "AWS Solutions Architect" })).toBeInTheDocument();
      expect(screen.getByText("Amazon Web Services")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /all certificates/i })).toHaveAttribute("href", "/certificates");
    });

    it("invokes notFound() when the certificate does not exist or is not publicly accessible", async () => {
      collaborators.detail.mockResolvedValueOnce({ status: "not_found" });
      collaborators.notFound.mockImplementation(() => {
        throw new Error("NEXT_NOT_FOUND");
      });

      await expect(
        CertificatePage({
          params: Promise.resolve({ slug: "private-or-draft-slug" }),
          searchParams: Promise.resolve({}),
        }),
      ).rejects.toThrow("NEXT_NOT_FOUND");

      expect(collaborators.notFound).toHaveBeenCalledTimes(1);
    });

    it("renders a user-friendly error alert and recovery link when detail query fails", async () => {
      collaborators.detail.mockResolvedValueOnce({ status: "error" });

      render(
        await CertificatePage({
          params: Promise.resolve({ slug: "aws-architect" }),
          searchParams: Promise.resolve({}),
        }),
      );

      const alert = screen.getByRole("alert");
      expect(alert).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Certificate temporarily unavailable" })).toBeInTheDocument();
      expect(
        screen.getByText(/The public certificate record could not be loaded at this time/i),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /all certificates/i })).toHaveAttribute("href", "/certificates");
    });

    it("generates contextual metadata when record is ready and falls back cleanly on error/not_found", async () => {
      collaborators.detail.mockResolvedValueOnce({
        status: "ready",
        certificate: sampleCertificate,
      });

      const readyMeta = await generateDetailMetadata({
        params: Promise.resolve({ slug: "aws-architect" }),
        searchParams: Promise.resolve({}),
      });
      expect(readyMeta.title).toBe(
        "AWS Solutions Architect — Certificates — HEROBRINE — THE LEGACY ARCHIVE",
      );
      expect(readyMeta.description).toBe("Verified public architectural credential.");

      collaborators.detail.mockResolvedValueOnce({ status: "not_found" });
      const fallbackMeta = await generateDetailMetadata({
        params: Promise.resolve({ slug: "missing-slug" }),
        searchParams: Promise.resolve({}),
      });
      expect(fallbackMeta.title).toBe("Certificates — HEROBRINE — THE LEGACY ARCHIVE");
    });
  });

  describe("Admin Certificates Page (app/admin/certificates/page.tsx)", () => {
    it("renders CertificateManager with data and handles edit query parameter", async () => {
      collaborators.admin.mockResolvedValueOnce({
        status: "ready",
        records: [sampleCertificate],
        achievements: [],
        skills: [],
        projects: [],
        media: [],
      });

      render(
        await AdminCertificatesPage({
          searchParams: Promise.resolve({ edit: "cert-uuid-42" }),
        }),
      );

      expect(screen.getByTestId("certificate-manager-stub")).toBeInTheDocument();
      expect(screen.getByText("Admin Manager Active")).toBeInTheDocument();
      expect(screen.getByText("Records: 1")).toBeInTheDocument();
      expect(screen.getByText("Editing: cert-uuid-42")).toBeInTheDocument();
    });

    it("handles edit query parameter passed as an array of strings", async () => {
      collaborators.admin.mockResolvedValueOnce({
        status: "ready",
        records: [],
        achievements: [],
        skills: [],
        projects: [],
        media: [],
      });

      render(
        await AdminCertificatesPage({
          searchParams: Promise.resolve({ edit: ["cert-first", "cert-second"] }),
        }),
      );

      expect(screen.getByText("Editing: cert-first")).toBeInTheDocument();
    });

    it("renders unavailable alert when Supabase or admin credentials are unconfigured", async () => {
      collaborators.admin.mockResolvedValueOnce({ status: "unavailable" });

      render(await AdminCertificatesPage({ searchParams: Promise.resolve({}) }));

      expect(screen.getByRole("heading", { name: "Certificate storage unavailable" })).toBeInTheDocument();
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(
        "The Supabase database or authenticated admin database token is not configured.",
      );
    });

    it("renders generic error alert when admin data loading encounters an unexpected error", async () => {
      collaborators.admin.mockResolvedValueOnce({ status: "error" });

      render(await AdminCertificatesPage({ searchParams: Promise.resolve({}) }));

      expect(screen.getByRole("heading", { name: "Certificate storage unavailable" })).toBeInTheDocument();
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("Certificate records could not be loaded. No records were changed.");
    });
  });
});

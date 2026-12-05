import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import type {
  CertificateAdminData,
  CertificateAdminRow,
} from "@/features/certificates/server/admin-repository";

const collaborators = vi.hoisted(() => ({
  refresh: vi.fn(),
  save: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  preview: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: collaborators.refresh }),
}));

vi.mock("@/features/certificates/server/actions", () => ({
  saveCertificateAction: collaborators.save,
  uploadCertificateDocumentAction: collaborators.upload,
  removeCertificateDocumentAssociationAction: collaborators.remove,
  getCertificateDocumentPreviewAction: collaborators.preview,
  deleteCertificateAction: collaborators.delete,
}));

import { CertificateManager } from "@/features/certificates/components/certificate-manager";

const record1: CertificateAdminRow = {
  id: "cert-uuid-1",
  slug: "aws-architect",
  title: "AWS Solutions Architect",
  issuer: "Amazon Web Services",
  description: "Advanced cloud architecture certification.",
  issued_on: "2026-01-15",
  verification: "verified",
  visibility: "public",
  publication_state: "published",
  featured: true,
  sort_order: 10,
  credential_reference: "AWS-SEC-9988",
  private_notes: "Checked via partner portal.",
  achievement_ids: ["ach-1"],
  skill_ids: ["skill-1"],
  project_ids: [],
  media_ids: ["doc-pending-1"],
  documents: [
    {
      id: "doc-pending-1",
      filename: "aws-cert.pdf",
      state: "pending",
      mimeType: "application/pdf",
      byteSize: 1024 * 1024,
      role: "primary",
    },
    {
      id: "doc-ready-img",
      filename: "badge.png",
      state: "ready",
      mimeType: "image/png",
      byteSize: 500 * 1024,
      role: "evidence",
    },
  ],
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-02-15T12:00:00Z",
};

const record2: CertificateAdminRow = {
  id: "cert-uuid-2",
  slug: "azure-fundamentals",
  title: "Azure Fundamentals",
  issuer: "Microsoft",
  description: "Introductory cloud foundations credential.",
  issued_on: "2025-06-01",
  verification: "draft",
  visibility: "private",
  publication_state: "draft",
  featured: false,
  sort_order: 20,
  credential_reference: null,
  private_notes: null,
  achievement_ids: [],
  skill_ids: [],
  project_ids: [],
  media_ids: ["doc-other-quarantined"],
  documents: [
    {
      id: "doc-other-quarantined",
      filename: "malware.pdf",
      state: "quarantined",
      mimeType: "application/pdf",
      byteSize: 2048,
      role: "evidence",
    },
  ],
  created_at: "2025-05-01T00:00:00Z",
  updated_at: "2025-06-02T10:00:00Z",
};

const mockAdminData: Extract<CertificateAdminData, { status: "ready" }> = {
  status: "ready",
  records: [record1, record2],
  achievements: [
    { id: "ach-1", label: "Cloud Master Achievement" },
    { id: "ach-2", label: "Developer Honor" },
  ],
  skills: [
    { id: "skill-1", label: "AWS Architecture" },
    { id: "skill-2", label: "TypeScript" },
  ],
  projects: [{ id: "proj-1", label: "Portfolio Site" }],
  media: [
    { id: "media-ready-1", label: "general-badge.png", state: "ready" },
    { id: "media-ready-2", label: "diploma-scan.webp", state: "ready" },
  ],
};

describe("CertificateManager Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders collection summary, table headers, and rows with formatted attributes", () => {
    render(<CertificateManager data={mockAdminData} />);

    expect(screen.getByRole("heading", { name: "Certificate records" })).toBeInTheDocument();
    expect(screen.getByText("COLLECTION / 2 RECORDS")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Credential archive" })).toBeInTheDocument();

    expect(screen.getByRole("columnheader", { name: "Certificate" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Issued" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "State" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Updated" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();

    expect(screen.getByText("AWS Solutions Architect")).toBeInTheDocument();
    expect(screen.getByText("Amazon Web Services / aws-architect")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2026")).toBeInTheDocument();
    expect(screen.getByText("verified / public / published / featured")).toBeInTheDocument();

    expect(screen.getByText("Azure Fundamentals")).toBeInTheDocument();
    expect(screen.getByText("Microsoft / azure-fundamentals")).toBeInTheDocument();
  });

  it("renders empty state when there are no certificate records", () => {
    const emptyData: Extract<CertificateAdminData, { status: "ready" }> = {
      ...mockAdminData,
      records: [],
    };
    render(<CertificateManager data={emptyData} />);

    expect(screen.getByRole("status")).toHaveTextContent("No certificate records yet.");
    expect(screen.getByText(/Create the first real credential when you are ready/i)).toBeInTheDocument();
  });

  it("filters records via the search input and displays empty search state if unmatched", async () => {
    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} />);

    const searchInput = screen.getByRole("searchbox");
    await user.type(searchInput, "azure");

    expect(screen.getByText("Azure Fundamentals")).toBeInTheDocument();
    expect(screen.queryByText("AWS Solutions Architect")).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, "non-existent-credential");

    expect(screen.getByRole("status")).toHaveTextContent("No matching certificates.");
    expect(screen.getByText(/Adjust the search or filter to widen the archive view/i)).toBeInTheDocument();

    await user.clear(searchInput);
    expect(screen.getByText("AWS Solutions Architect")).toBeInTheDocument();
    expect(screen.getByText("Azure Fundamentals")).toBeInTheDocument();
  });

  it("filters records using the filter dropdown for featured, draft, verified, and visibility", async () => {
    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} />);

    const filterSelect = screen.getByLabelText("Filter");

    // Filter by featured
    await user.selectOptions(filterSelect, "featured");
    expect(screen.getByText("AWS Solutions Architect")).toBeInTheDocument();
    expect(screen.queryByText("Azure Fundamentals")).not.toBeInTheDocument();

    // Filter by draft
    await user.selectOptions(filterSelect, "draft");
    expect(screen.getByText("Azure Fundamentals")).toBeInTheDocument();
    expect(screen.queryByText("AWS Solutions Architect")).not.toBeInTheDocument();

    // Filter by verified
    await user.selectOptions(filterSelect, "verified");
    expect(screen.getByText("AWS Solutions Architect")).toBeInTheDocument();
    expect(screen.queryByText("Azure Fundamentals")).not.toBeInTheDocument();

    // Reset to all
    await user.selectOptions(filterSelect, "all");
    expect(screen.getByText("AWS Solutions Architect")).toBeInTheDocument();
    expect(screen.getByText("Azure Fundamentals")).toBeInTheDocument();
  });

  it("sorts records alphabetically by title and by issue date", async () => {
    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} />);

    const sortSelect = screen.getByLabelText("Sort by");

    // Sort by title
    await user.selectOptions(sortSelect, "title");
    const rows = screen.getAllByRole("row");
    // Row 0 is the table header, Row 1 should be AWS (A comes before Azure Fundamentals: 'AWS' vs 'Azure')
    expect(rows[1]).toHaveTextContent("AWS Solutions Architect");
    expect(rows[2]).toHaveTextContent("Azure Fundamentals");

    // Sort by issue date (descending: 2026-01-15 before 2025-06-01)
    await user.selectOptions(sortSelect, "issued");
    const rowsAfterSort = screen.getAllByRole("row");
    expect(rowsAfterSort[1]).toHaveTextContent("AWS Solutions Architect");
    expect(rowsAfterSort[2]).toHaveTextContent("Azure Fundamentals");
  });

  it("opens create editor with defaults and cancels back to list", async () => {
    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} />);

    await user.click(screen.getByRole("button", { name: "Add certificate" }));

    expect(screen.getByRole("heading", { name: "Add certificate" })).toBeInTheDocument();
    expect(screen.getByText("CREDENTIAL / NEW")).toBeInTheDocument();

    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Public URL slug")).toHaveValue("");
    expect(screen.getByLabelText("Issuing organization")).toHaveValue("");
    expect(screen.getByLabelText("Verification")).toHaveValue("draft");
    expect(screen.getByLabelText("Visibility")).toHaveValue("private");
    expect(screen.getByLabelText("Publication state")).toHaveValue("draft");
    expect(screen.getByLabelText("Sort order")).toHaveValue(0);

    // Cancel editing
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Add certificate" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Credential archive" })).toBeInTheDocument();
    expect(collaborators.refresh).toHaveBeenCalled();
  });

  it("opens edit editor with pre-populated values and handles initialEditId prop", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<CertificateManager data={mockAdminData} />);

    const editButtons = screen.getAllByRole("button", { name: "Edit" });
    await user.click(editButtons[0]);

    expect(screen.getByRole("heading", { name: "Revise certificate" })).toBeInTheDocument();
    expect(screen.getByText("CREDENTIAL / EDIT")).toBeInTheDocument();

    expect(screen.getByLabelText("Title")).toHaveValue("AWS Solutions Architect");
    expect(screen.getByLabelText("Public URL slug")).toHaveValue("aws-architect");
    expect(screen.getByLabelText("Issuing organization")).toHaveValue("Amazon Web Services");
    expect(screen.getByLabelText("Issue date")).toHaveValue("2026-01-15");
    expect(screen.getByLabelText("Verification")).toHaveValue("verified");
    expect(screen.getByLabelText("Visibility")).toHaveValue("public");
    expect(screen.getByLabelText("Publication state")).toHaveValue("published");
    expect(screen.getByLabelText("Sort order")).toHaveValue(10);
    expect(screen.getByLabelText(/feature this verified/i)).toBeChecked();
    expect(screen.getByLabelText(/credential reference/i)).toHaveValue("AWS-SEC-9988");
    expect(screen.getByLabelText(/private notes/i)).toHaveValue("Checked via partner portal.");

    // Direct initialEditId test with fresh mount
    unmount();
    render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-2" />);
    expect(screen.getByRole("heading", { name: "Revise certificate" })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Azure Fundamentals");
  });

  it("displays server validation field errors and status message upon form rejection", async () => {
    collaborators.save.mockResolvedValueOnce({
      status: "invalid",
      fieldErrors: {
        title: "Title must not be empty.",
        slug: "Enter a valid slug.",
      },
      message: "Please correct the highlighted form errors.",
    });

    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-1" />);

    await user.click(screen.getByRole("button", { name: "Continue to secure save" }));
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(screen.getByText("Title must not be empty.")).toBeInTheDocument();
      expect(screen.getByText("Enter a valid slug.")).toBeInTheDocument();
      expect(screen.getByText("Please correct the highlighted form errors.")).toBeInTheDocument();
    });
  });

  it("renders relation choices and scopes non-ready media to the active certificate", () => {
    const { unmount } = render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-1" />);

    // Achievements options
    expect(screen.getByLabelText("Cloud Master Achievement")).toBeChecked();
    expect(screen.getByLabelText("Developer Honor")).not.toBeChecked();

    // Skills options
    expect(screen.getByLabelText("AWS Architecture")).toBeChecked();
    expect(screen.getByLabelText("TypeScript")).not.toBeChecked();

    // Ready media is visible to all
    expect(screen.getByLabelText("general-badge.png")).toBeInTheDocument();

    // doc-pending-1 is attached to cert-uuid-1 with pending state, so it appears
    expect(screen.getByText(/aws-cert.pdf — pending \(existing link\)/i)).toBeInTheDocument();
    // doc-other-quarantined is attached to cert-uuid-2, so it should NOT appear here
    expect(screen.queryByText(/malware.pdf/i)).not.toBeInTheDocument();

    // Fresh mount for cert-uuid-2
    unmount();
    render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-2" />);
    expect(screen.getByText(/malware.pdf — quarantined \(existing link\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/aws-cert.pdf/i)).not.toBeInTheDocument();
  });

  it("handles empty relation option lists with an accessible hint", () => {
    const noRelationsData: Extract<CertificateAdminData, { status: "ready" }> = {
      ...mockAdminData,
      achievements: [],
      skills: [],
      projects: [],
      media: [],
      records: [{ ...record2, documents: [], media_ids: [] }],
    };

    render(<CertificateManager data={noRelationsData} initialEditId="cert-uuid-2" />);
    const emptyHints = screen.getAllByText("No records are available to connect yet.");
    expect(emptyHints.length).toBe(3); // achievements, skills, projects
    expect(screen.getByText("No ready media is available.")).toBeInTheDocument();
  });

  it("handles document upload validation and successful upload execution", async () => {
    const user = userEvent.setup();
    render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-1" />);

    // Click upload without selecting a file first
    const uploadButton = screen.getByRole("button", { name: /primary document upload/i });
    await user.click(uploadButton);
    expect(
      screen.getByText("Select a JPEG, PNG, WebP, or PDF document first."),
    ).toBeInTheDocument();

    // Select an image file and check preview
    const fileInput = screen.getByLabelText(/choose document/i);
    const mockImageFile = new File(["fake-image-content"], "test-card.png", { type: "image/png" });
    await user.upload(fileInput, mockImageFile);

    expect(screen.getByAltText("Selected certificate document preview")).toBeInTheDocument();

    // Change role to evidence
    const roleSelect = screen.getByLabelText("Document role");
    await user.selectOptions(roleSelect, "evidence");

    collaborators.upload.mockResolvedValueOnce({
      success: true,
      message: "Supporting evidence uploaded successfully.",
    });

    const uploadEvidenceButton = screen.getByRole("button", { name: /secure evidence upload/i });
    await user.click(uploadEvidenceButton);
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.upload).toHaveBeenCalledTimes(1);
      expect(collaborators.upload.mock.calls[0]?.[0].get("mfa_code")).toBe("123456");
      expect(screen.getByText("Supporting evidence uploaded successfully.")).toBeInTheDocument();
      expect(collaborators.refresh).toHaveBeenCalled();
    });
  });

  it("handles document preview requests and association removal", async () => {
    const user = userEvent.setup();
    collaborators.preview.mockResolvedValueOnce({
      success: true,
      message: "Temporary preview link generated.",
      signedUrl: "https://signed.test/preview-aws-cert.pdf",
      expiresAt: Math.floor(Date.now() / 1000) + 300,
    });

    render(<CertificateManager data={mockAdminData} initialEditId="cert-uuid-1" />);

    // Request preview for the PDF document
    const previewButtons = screen.getAllByRole("button", { name: "Preview" });
    await user.click(previewButtons[0]);

    await waitFor(() => {
      expect(collaborators.preview).toHaveBeenCalledWith("cert-uuid-1", "doc-pending-1");
      const pdfFrame = screen.getByTitle("aws-cert.pdf admin preview");
      expect(pdfFrame).toHaveAttribute("src", "https://signed.test/preview-aws-cert.pdf");
      expect(screen.getByText(/preview expires/i)).toBeInTheDocument();
    });

    // Remove association
    collaborators.remove.mockResolvedValueOnce({
      success: true,
      message: "Document association removed.",
    });

    const removeButtons = screen.getAllByRole("button", { name: "Remove association" });
    await user.click(removeButtons[0]);
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.remove).toHaveBeenCalledWith("cert-uuid-1", "doc-pending-1", "123456");
      expect(screen.getByText("Document association removed.")).toBeInTheDocument();
      expect(collaborators.refresh).toHaveBeenCalled();
    });
  });

  it("requires a fresh code and explicit destructive confirmation before deleting a certificate", async () => {
    const user = userEvent.setup();
    collaborators.delete.mockResolvedValueOnce({
      status: "success",
      message: "Certificate deleted. Its linked records and media files remain.",
    });
    render(<CertificateManager data={mockAdminData} />);

    await user.click(screen.getByRole("button", { name: "Delete AWS Solutions Architect" }));
    expect(screen.getByText(/linked achievements, skills, projects, and media files remain/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.delete).toHaveBeenCalledWith("cert-uuid-1", "123456");
      expect(screen.getByText(/Certificate deleted/)).toBeInTheDocument();
    });
  });
});

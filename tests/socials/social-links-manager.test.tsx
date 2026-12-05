import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  createSocialLinkAction: vi.fn(),
  updateSocialLinkAction: vi.fn(),
  deleteSocialLinkAction: vi.fn(),
  initializeOwnerProfileAction: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: collaborators.refresh }),
}));
vi.mock("@/features/socials/server/actions", () => ({
  createSocialLinkAction: collaborators.createSocialLinkAction,
  updateSocialLinkAction: collaborators.updateSocialLinkAction,
  deleteSocialLinkAction: collaborators.deleteSocialLinkAction,
  initializeOwnerProfileAction: collaborators.initializeOwnerProfileAction,
}));

import { SocialLinksManager } from "@/features/socials/components/social-links-manager";

const socialLink = {
  id: "a1111111-1111-4111-8111-111111111111",
  label: "GitHub",
  url: "https://github.com/example",
  visibility: "public" as const,
  sortOrder: 1,
};

function renderManager(
  data: Parameters<typeof SocialLinksManager>[0]["data"] = {
    status: "ready",
    links: [socialLink],
  },
) {
  return render(
    <SocialLinksManager data={data} />,
  );
}

beforeEach(() => {
  collaborators.createSocialLinkAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Social link added.",
  });
  collaborators.updateSocialLinkAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Social link updated.",
  });
  collaborators.deleteSocialLinkAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Social link deleted.",
  });
  collaborators.initializeOwnerProfileAction.mockReset().mockResolvedValue({
    status: "success",
    message: "The existing public profile is connected to the owner account.",
  });
  collaborators.refresh.mockReset();
});

describe("SocialLinksManager", () => {
  it("requires a fresh code before connecting the existing owner profile", async () => {
    renderManager({ status: "profile_missing" });
    expect(
      screen.getByText(
        "The existing public identity is not connected to its owner profile record yet.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Connect existing profile" }));
    expect(screen.getByText("Connect the existing profile to the owner account")).toBeInTheDocument();
    expect(collaborators.initializeOwnerProfileAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.initializeOwnerProfileAction).toHaveBeenCalledWith(
        "123456",
      );
    });
    expect(collaborators.refresh).toHaveBeenCalled();
  });

  it("adds a link from the simple title, URL, and visibility form", async () => {
    renderManager();
    fireEvent.change(screen.getByLabelText("Link title"), {
      target: { value: "LinkedIn" },
    });
    fireEvent.change(screen.getByLabelText("URL", { selector: "input" }), {
      target: { value: "https://linkedin.com/in/example" },
    });
    fireEvent.change(screen.getByLabelText("Visibility"), {
      target: { value: "public" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add link" }));

    await waitFor(() => {
      expect(collaborators.createSocialLinkAction).toHaveBeenCalledTimes(1);
    });
    const formData = collaborators.createSocialLinkAction.mock.calls[0]?.[0] as FormData;
    expect(formData.get("title")).toBe("LinkedIn");
    expect(formData.get("url")).toBe("https://linkedin.com/in/example");
    expect(formData.get("visibility")).toBe("public");
    expect(collaborators.refresh).toHaveBeenCalled();
  });

  it("requires a fresh code before submitting an edit", async () => {
    renderManager();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getAllByLabelText("URL", { selector: "input" })[1]!, {
      target: { value: "https://gitlab.com/example" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue to secure edit" }));

    expect(screen.getByRole("heading", { name: "Confirm this operation" })).toBeInTheDocument();
    expect(screen.getByText("Edit social link")).toBeInTheDocument();
    expect(collaborators.updateSocialLinkAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.updateSocialLinkAction).toHaveBeenCalledTimes(1);
    });
    const [id, formData] = collaborators.updateSocialLinkAction.mock.calls[0] as [
      string,
      FormData,
    ];
    expect(id).toBe(socialLink.id);
    expect(formData.get("mfa_code")).toBe("123456");
    expect(formData.get("url")).toBe("https://gitlab.com/example");
  });

  it("requires a fresh code and explicit confirmation before deletion", async () => {
    renderManager();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("heading", { name: "Confirm this operation" })).toBeInTheDocument();
    expect(screen.getByText("Delete social link")).toBeInTheDocument();
    expect(collaborators.deleteSocialLinkAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.deleteSocialLinkAction).toHaveBeenCalledWith(
        socialLink.id,
        "654321",
      );
    });
  });
});

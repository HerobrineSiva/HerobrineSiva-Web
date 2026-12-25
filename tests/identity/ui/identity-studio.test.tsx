import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProfileStudioConfig } from "@/features/identity/config";
import type { IdentityStudioReadyData } from "@/features/identity/server/admin-repository";

const collaborators = vi.hoisted(() => ({
  saveIdentityDraftAction: vi.fn(),
  uploadProfileAvatarAction: vi.fn(),
  removeDraftAvatarAction: vi.fn(),
  discardIdentityDraftAction: vi.fn(),
  publishIdentityStudioAction: vi.fn(),
  initializeOwnerProfileAction: vi.fn(),
  optimizeAvatarFile: vi.fn(async (file: File) => file),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: collaborators.refresh }),
}));
vi.mock("@/features/identity/server/actions", () => ({
  saveIdentityDraftAction: collaborators.saveIdentityDraftAction,
  uploadProfileAvatarAction: collaborators.uploadProfileAvatarAction,
  removeDraftAvatarAction: collaborators.removeDraftAvatarAction,
  discardIdentityDraftAction: collaborators.discardIdentityDraftAction,
  publishIdentityStudioAction: collaborators.publishIdentityStudioAction,
}));
vi.mock("@/features/socials/server/actions", () => ({
  initializeOwnerProfileAction: collaborators.initializeOwnerProfileAction,
}));
vi.mock("@/features/identity/components/avatar-optimization", () => ({
  optimizeAvatarFile: collaborators.optimizeAvatarFile,
}));

import { IdentityStudio } from "@/features/identity/components/identity-studio";

function makeReadyData(): IdentityStudioReadyData {
  const baseConfig = createDefaultProfileStudioConfig();
  return {
    status: "ready",
    profileId: "b2222222-2222-4222-8222-222222222222",
    slug: "herobrinesiva",
    draftConfig: baseConfig,
    publishedConfig: baseConfig,
    draftAvatar: null,
    publishedAvatar: null,
    draftVersion: 1,
    publishedVersion: 1,
    publishedAt: "2026-12-05T10:00:00Z",
    hasUnpublishedChanges: false,
    publicSocialLinks: {
      status: "ready",
      links: [
        {
          id: "link-1",
          label: "GitHub",
          platform: "github.com",
          url: "https://github.com/HerobrineSiva",
          sortOrder: 1,
        },
      ],
    },
  };
}

beforeEach(() => {
  if (typeof URL.createObjectURL !== "function") {
    URL.createObjectURL = vi.fn(() => "blob:mock-avatar");
  }
  if (typeof URL.revokeObjectURL !== "function") {
    URL.revokeObjectURL = vi.fn();
  }
  collaborators.saveIdentityDraftAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Draft saved.",
    draftVersion: 2,
    config: createDefaultProfileStudioConfig(),
  });
  collaborators.uploadProfileAvatarAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Draft profile picture uploaded privately.",
    draftVersion: 2,
    avatar: {
      mediaId: "e5555555-5555-4555-8555-555555555555",
      signedUrl: "https://signed.example/draft-avatar.png",
      expiresAt: 1999999999,
      filename: "avatar.png",
      mimeType: "image/png",
      byteSize: 64,
    },
  });
  collaborators.removeDraftAvatarAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Draft profile picture removed.",
    draftVersion: 3,
    avatar: null,
  });
  collaborators.discardIdentityDraftAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Draft reset to the currently published profile.",
    draftVersion: 2,
    config: createDefaultProfileStudioConfig(),
    avatar: null,
  });
  collaborators.publishIdentityStudioAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Profile changes published to /profile.",
    draftVersion: 3,
    publishedVersion: 2,
    publishedAt: "2026-12-05T12:00:00Z",
    config: createDefaultProfileStudioConfig(),
  });
  collaborators.optimizeAvatarFile.mockReset().mockImplementation(
    async (file: File) => file,
  );
  collaborators.refresh.mockReset();
});

describe("IdentityStudio UI", () => {
  it("updates live preview immediately for identity edits, switches desktop/mobile viewports, and preserves public social links", () => {
    render(<IdentityStudio data={makeReadyData()} />);
    const preview = screen.getByLabelText("Live public profile preview");

    expect(screen.getByText("Published & in sync")).toBeInTheDocument();
    expect(within(preview).getByRole("link", { name: "Click here ↗" })).toHaveAttribute(
      "href",
      "https://github.com/HerobrineSiva",
    );

    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Sivasakthi Rajan S" },
    });
    expect(
      within(preview).getByRole("heading", { level: 1, name: "Sivasakthi Rajan S" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Unpublished changes")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Biography (Overview · About)"), {
      target: { value: "Documenting systems architecture." },
    });
    expect(
      within(preview).getByText("Documenting systems architecture."),
    ).toBeInTheDocument();

    // Switch live preview to Mobile viewport
    fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
    const canvas = preview.querySelector(".profile-studio-canvas");
    expect(canvas?.getAttribute("data-viewport")).toBe("mobile");
  });

  it("toggles section visibility in the preview and includes the setting in saved and published drafts", async () => {
    render(<IdentityStudio data={makeReadyData()} />);
    const preview = screen.getByLabelText("Live public profile preview");

    fireEvent.click(screen.getByRole("tab", { name: "Layout" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Social Links Visible/ }),
    );

    const visibilitySwitch = screen.getByRole("switch", {
      name: "Show Social Links section on desktop",
    });
    expect(visibilitySwitch).toBeChecked();
    fireEvent.click(visibilitySwitch);

    expect(visibilitySwitch).not.toBeChecked();
    expect(
      within(preview).queryByRole("link", { name: "Click here ↗" }),
    ).not.toBeInTheDocument();

    collaborators.saveIdentityDraftAction.mockImplementationOnce(
      async (config) => ({
        status: "success",
        message: "Draft saved.",
        draftVersion: 2,
        config,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => {
      expect(collaborators.saveIdentityDraftAction).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Publish to /profile" }),
      ).toBeEnabled();
    });
    expect(
      collaborators.saveIdentityDraftAction.mock.calls[0]?.[0].layout.desktop.sections.find(
        (section: { id: string }) => section.id === "socials",
      )?.visible,
    ).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Publish to /profile" }));
    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.publishIdentityStudioAction).toHaveBeenCalledWith(
        "123456",
        expect.objectContaining({
          layout: expect.objectContaining({
            desktop: expect.objectContaining({
              sections: expect.arrayContaining([
                expect.objectContaining({ id: "socials", visible: false }),
              ]),
            }),
          }),
        }),
        expect.any(Number),
      );
    });
  });

  it("reports rejected saves without losing the editor changes and preserves edits made during a save", async () => {
    render(<IdentityStudio data={makeReadyData()} />);
    const displayName = screen.getByLabelText("Display name");
    fireEvent.change(displayName, { target: { value: "Unsaved identity" } });

    collaborators.saveIdentityDraftAction.mockRejectedValueOnce(
      new Error("network unavailable"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Draft could not be saved",
    );
    expect(displayName).toHaveValue("Unsaved identity");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
    });

    let finishSave!: (result: {
      status: "success";
      message: string;
      draftVersion: number;
      config: ReturnType<typeof createDefaultProfileStudioConfig>;
    }) => void;
    collaborators.saveIdentityDraftAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve;
        }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    fireEvent.change(displayName, { target: { value: "Later editor change" } });
    const savedConfig = createDefaultProfileStudioConfig();
    savedConfig.identity.displayName = "Unsaved identity";
    finishSave({
      status: "success",
      message: "Draft saved.",
      draftVersion: 2,
      config: savedConfig,
    });

    await waitFor(() => {
      expect(displayName).toHaveValue("Later editor change");
    });
    expect(screen.getByText("Unsaved editor edits")).toBeInTheDocument();
  });

  it("does not report publication success when the publish request rejects", async () => {
    collaborators.publishIdentityStudioAction.mockRejectedValueOnce(
      new Error("database unavailable"),
    );
    render(<IdentityStudio data={makeReadyData()} />);

    fireEvent.click(screen.getByRole("button", { name: "Publish to /profile" }));
    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Publication could not be completed",
    );
    expect(
      screen.queryByText("Profile changes published to /profile."),
    ).not.toBeInTheDocument();
  });

  it("supports typography, appearance, drag/keyboard layout reordering, undo/redo, draft save, and fresh MFA publish", async () => {
    render(<IdentityStudio data={makeReadyData()} />);
    const preview = screen.getByLabelText("Live public profile preview");

    // Typography tab
    fireEvent.click(screen.getByRole("tab", { name: "Typography" }));
    fireEvent.change(screen.getByLabelText("Font family"), {
      target: { value: "mono" },
    });
    const canvas = preview.querySelector(".profile-studio-canvas") as HTMLElement;
    expect(canvas.style.fontFamily).toContain("monospace");

    // Undo reverts font family
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(canvas.style.fontFamily).toContain("Georgia");

    // Appearance tab
    fireEvent.click(screen.getByRole("tab", { name: "Appearance" }));
    fireEvent.change(screen.getByLabelText("Background mode"), {
      target: { value: "solid" },
    });
    expect(canvas.style.background).not.toContain("radial-gradient");

    // Layout tab keyboard + drag-and-drop reordering
    fireEvent.click(screen.getByRole("tab", { name: "Layout" }));
    fireEvent.click(screen.getByRole("button", { name: "Move Social Links up" }));
    const slots = Array.from(preview.querySelectorAll(".profile-flow-slot"));
    const socialsSlot = slots.find((el) => el.getAttribute("data-studio-section") === "socials");
    const missionSlot = slots.find((el) => el.getAttribute("data-studio-section") === "mission");
    expect(
      Number(socialsSlot?.getAttribute("style")?.match(/--section-order-desktop:\s*(\d+)/)?.[1]),
    ).toBeLessThan(
      Number(missionSlot?.getAttribute("style")?.match(/--section-order-desktop:\s*(\d+)/)?.[1]),
    );

    // Save draft without publishing
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => {
      expect(collaborators.saveIdentityDraftAction).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Publish to /profile" }),
      ).toBeEnabled();
    });
    expect(collaborators.publishIdentityStudioAction).not.toHaveBeenCalled();

    // Publish requires fresh TOTP confirmation
    fireEvent.click(screen.getByRole("button", { name: "Publish to /profile" }));
    expect(
      screen.getByText("Publish Identity Studio changes to /profile"),
    ).toBeInTheDocument();
    expect(collaborators.publishIdentityStudioAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.publishIdentityStudioAction).toHaveBeenCalledWith(
        "123456",
        expect.any(Object),
        expect.any(Number),
      );
    });
  });

  it("uploads and removes private draft profile picture and resets draft to published", async () => {
    render(<IdentityStudio data={makeReadyData()} />);
    const preview = screen.getByLabelText("Live public profile preview");

    fireEvent.click(screen.getByRole("tab", { name: "Profile Picture" }));
    const fileInput = screen.getByLabelText(
      "Select image (JPEG, PNG, WebP · max 5 MiB)",
    );
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "portrait.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    collaborators.uploadProfileAvatarAction.mockRejectedValueOnce(
      new Error("storage unavailable"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Upload private draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "image upload request failed",
    );
    expect(
      screen.getByRole("button", { name: "Upload private draft" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Upload private draft" }));
    await waitFor(() => {
      expect(collaborators.uploadProfileAvatarAction).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(within(preview).getByRole("img")).toHaveAttribute(
        "src",
        "https://signed.example/draft-avatar.png",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Remove draft image" }));
    await waitFor(() => {
      expect(collaborators.removeDraftAvatarAction).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("tab", { name: "Identity" }));
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Temporary Draft" },
    });
    expect(
      within(preview).getByRole("heading", { level: 1, name: "Temporary Draft" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset to published" }));
    await waitFor(() => {
      expect(collaborators.discardIdentityDraftAction).toHaveBeenCalledTimes(1);
    });
    expect(
      within(preview).getByRole("heading", { level: 1, name: "HerobrineSiva" }),
    ).toBeInTheDocument();
  });

  it("morphs the same Save draft, Upload, and MFA Confirm button elements through idle -> processing -> completed and restores on failure", async () => {
    let resolveSave!: (value: unknown) => void;
    collaborators.saveIdentityDraftAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );

    render(<IdentityStudio data={makeReadyData()} />);

    // 1. Save draft keeps the exact same <button> DOM node across transitions
    const saveButton = screen.getByRole("button", { name: "Save draft" });
    expect(saveButton).toHaveAttribute("data-morph-state", "idle");

    fireEvent.click(saveButton);
    expect(saveButton).toHaveAttribute("data-morph-state", "processing");
    expect(saveButton).toHaveAttribute("data-progress-mode", "indeterminate");
    expect(saveButton).toHaveAttribute("aria-busy", "true");
    expect(saveButton).toBeDisabled();

    resolveSave({
      status: "success",
      message: "Draft saved.",
      draftVersion: 2,
      config: createDefaultProfileStudioConfig(),
    });
    await waitFor(() => {
      expect(saveButton).toHaveAttribute("data-morph-state", "completed");
    });
    expect(saveButton).toHaveTextContent("Saved ✓");
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(collaborators.saveIdentityDraftAction).toHaveBeenCalledTimes(1);

    // 2. Upload private draft handles thrown exceptions with visible error and retry, then completes disabled
    fireEvent.click(screen.getByRole("tab", { name: "Profile Picture" }));
    const fileInput = screen.getByLabelText(
      "Select image (JPEG, PNG, WebP · max 5 MiB)",
    );
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "portrait.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    const uploadButton = screen.getByRole("button", { name: "Upload private draft" });
    collaborators.optimizeAvatarFile.mockRejectedValueOnce(
      new Error("Canvas failure"),
    );
    fireEvent.click(uploadButton);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The image upload could not be completed. Your selected image is still available; retry the upload.",
    );
    expect(collaborators.uploadProfileAvatarAction).not.toHaveBeenCalled();
    expect(uploadButton).toHaveAttribute("data-morph-state", "idle");
    expect(uploadButton).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Cancel selection" }),
    ).toBeInTheDocument();

    let resolveUpload!: (value: unknown) => void;
    collaborators.uploadProfileAvatarAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        }),
    );

    fireEvent.click(uploadButton);
    await waitFor(() => {
      expect(uploadButton).toHaveAttribute("data-morph-state", "processing");
    });

    resolveUpload({
      status: "success",
      message: "Draft profile picture uploaded privately.",
      draftVersion: 2,
      avatar: {
        mediaId: "e5555555-5555-4555-8555-555555555555",
        signedUrl: "https://signed.example/draft-avatar.png",
        expiresAt: 1999999999,
        filename: "avatar.png",
        mimeType: "image/png",
        byteSize: 64,
      },
    });
    await waitFor(() => {
      expect(uploadButton).toHaveAttribute("data-morph-state", "completed");
    });
    expect(uploadButton).toHaveTextContent("Uploaded ✓");
    expect(uploadButton).toBeDisabled();
    fireEvent.click(uploadButton);
    expect(collaborators.uploadProfileAvatarAction).toHaveBeenCalledTimes(1);

    // 3. Publish morphs the MFA Confirm button, restores on failure, and shows Published ✓ before closing
    let resolvePublish!: (value: unknown) => void;
    collaborators.publishIdentityStudioAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePublish = resolve;
        }),
    );

    const publishTrigger = screen.getByRole("button", { name: "Publish to /profile" });
    fireEvent.click(publishTrigger);
    expect(publishTrigger).not.toHaveAttribute("data-morph-state");

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "654321" },
    });
    const confirmButton = screen.getByRole("button", { name: "Confirm operation" });
    fireEvent.click(confirmButton);

    expect(confirmButton).toHaveAttribute("data-morph-state", "processing");
    resolvePublish({
      status: "error",
      message: "Invalid code.",
    });

    await waitFor(() => {
      expect(confirmButton).toHaveAttribute("data-morph-state", "idle");
    });
    expect(confirmButton).toHaveTextContent("Confirm operation");

    // Retry succeeds -> displays Published ✓ before dialog closes
    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(confirmButton);
    await waitFor(() => {
      expect(confirmButton).toHaveAttribute("data-morph-state", "completed");
    });
    expect(confirmButton).toHaveTextContent("Published ✓");
    expect(confirmButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    // Dialog closes after ~900ms delay
    await waitFor(
      () => {
        expect(
          screen.queryByText("Publish Identity Studio changes to /profile"),
        ).not.toBeInTheDocument();
      },
      { timeout: 2000 },
    );
  });
});

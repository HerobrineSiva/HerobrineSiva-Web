import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";

describe("FreshMfaConfirmation", () => {
  it("cancels without invoking the protected operation", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn(async () => ({ success: true, message: "Done." }));
    render(
      <FreshMfaConfirmation
        onCancel={onCancel}
        onConfirm={onConfirm}
        operation="Delete certificate"
      />,
    );

    expect(screen.getByText("Delete certificate")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows a safe failure message when the protected operation rejects", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(async () => {
      throw new Error("internal service detail");
    });
    render(
      <FreshMfaConfirmation
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        operation="Create project"
      />,
    );

    await user.type(screen.getByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The operation could not be completed.",
      );
    });
    expect(screen.queryByText("internal service detail")).not.toBeInTheDocument();
  });

  it("clears an invalid code and prevents duplicate in-flight submissions", async () => {
    const user = userEvent.setup();
    let resolveOperation: ((result: { success: boolean; message: string }) => void) | undefined;
    const onConfirm = vi.fn(
      () =>
        new Promise<{ success: boolean; message: string }>((resolve) => {
          resolveOperation = resolve;
        }),
    );
    render(
      <FreshMfaConfirmation
        onCancel={vi.fn()}
        onConfirm={onConfirm}
        operation="Update skill"
      />,
    );

    const code = screen.getByLabelText("Authenticator code");
    await user.type(code, "123456");
    const confirm = screen.getByRole("button", { name: "Confirm operation" });
    await user.click(confirm);
    await user.click(confirm);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(confirm).toBeDisabled();
    resolveOperation?.({ success: false, message: "The code is invalid or expired." });

    await waitFor(() => {
      expect(code).toHaveValue("");
      expect(screen.getByRole("alert")).toHaveTextContent("invalid or expired");
    });

    await user.type(code, "654321");
    fireEvent.keyDown(code, { key: "Enter", code: "Enter" });
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
  });
});

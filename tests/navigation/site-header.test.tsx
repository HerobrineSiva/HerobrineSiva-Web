import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterAll, describe, expect, it, vi } from "vitest";
import { adminNavigationGroups } from "@/features/admin/data";
import { SiteHeader } from "@/components/site-shell/site-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/projects",
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function expectProtectedAdminLinksHidden() {
  for (const { label } of adminNavigationGroups.flatMap(({ items }) => items)) {
    expect(
      screen.queryByRole("link", { name: new RegExp(`^${label}$`) }),
    ).not.toBeInTheDocument();
  }
}

const dialogPrototype = HTMLDialogElement.prototype;
const originalShowModal = Object.getOwnPropertyDescriptor(
  dialogPrototype,
  "showModal",
);
const originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, "close");

Object.defineProperty(dialogPrototype, "showModal", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  },
});
Object.defineProperty(dialogPrototype, "close", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.removeAttribute("open");
  },
});

afterAll(() => {
  if (originalShowModal) {
    Object.defineProperty(dialogPrototype, "showModal", originalShowModal);
  } else {
    Reflect.deleteProperty(dialogPrototype, "showModal");
  }
  if (originalClose) {
    Object.defineProperty(dialogPrototype, "close", originalClose);
  } else {
    Reflect.deleteProperty(dialogPrototype, "close");
  }
});

describe("SiteHeader floating navigation", () => {
  it("opens the centered navigation panel from the menu button", async () => {
    render(<SiteHeader />);

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(toggle);

    expect(await screen.findByRole("dialog", { name: "Primary navigation" }))
      .toHaveAttribute("open");
    expect(screen.getByRole("heading", { name: "Explore" })).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "ARCHIVE" })).toHaveFocus();
  });

  it("opens category submenus while preserving every existing route label and URL", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "ARCHIVE" }));

    expect(screen.getByRole("heading", { name: "ARCHIVE" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();

    const expectedArchiveLinks = [
      ["HOME", "/"],
      ["HALL OF FAME", "/hall-of-fame"],
      ["PROJECTS", "/projects"],
      ["SKILLS", "/skills"],
      ["ACHIEVEMENTS", "/achievements"],
      ["CERTIFICATES", "/certificates"],
      ["KNOWLEDGE", "/knowledge"],
    ];
    for (const [label, href] of expectedArchiveLinks) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    }

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Explore" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ARCHIVE" })).toHaveFocus();
  });

  it("supports touch-generated clicks on the menu and category controls", () => {
    render(<SiteHeader />);

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.pointerDown(toggle, { pointerType: "touch" });
    fireEvent.pointerUp(toggle, { pointerType: "touch" });
    fireEvent.click(toggle);

    const archiveButton = screen.getByRole("button", { name: "ARCHIVE" });
    fireEvent.pointerDown(archiveButton, { pointerType: "touch" });
    fireEvent.pointerUp(archiveButton, { pointerType: "touch" });
    fireEvent.click(archiveButton);

    expect(screen.getByRole("heading", { name: "ARCHIVE" })).toBeInTheDocument();
  });

  it("preserves the safe owner-access entry before authentication", () => {
    render(<SiteHeader ownerNavigationState="unauthenticated" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    fireEvent.click(screen.getByRole("button", { name: "PROFILE" }));
    expect(screen.getByRole("link", { name: "PROFILE" })).toHaveAttribute(
      "href",
      "/profile",
    );
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    fireEvent.click(screen.getByRole("button", { name: "OWNER ACCESS" }));
    expect(
      screen.getByRole("link", { name: "Verify Owner Access" }),
    ).toHaveAttribute("href", "/admin");
    expectProtectedAdminLinksHidden();
  });

  it("shows shared admin destinations after owner authentication and MFA", () => {
    render(<SiteHeader ownerNavigationState="verified" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "OWNER ACCESS" }));

    const expectedLinks = adminNavigationGroups.flatMap(({ items }) => items);
    const ownerNavigation = screen.getByRole("navigation", {
      name: "OWNER ACCESS navigation",
    });
    const actualHrefs = within(ownerNavigation)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(actualHrefs).toEqual(expectedLinks.map(({ href }) => href));
    expect(new Set(actualHrefs).size).toBe(actualHrefs.length);

    for (const { href, label } of expectedLinks) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    }
    expect(
      screen.queryByRole("link", { name: "OWNER ACCESS" }),
    ).not.toBeInTheDocument();
  });

  it("updates the open submenu when authentication state changes after MFA", () => {
    const { rerender } = render(
      <SiteHeader ownerNavigationState="mfa-required" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "OWNER ACCESS" }));
    expect(
      screen.getByRole("link", { name: "Verify Owner Access" }),
    ).toBeInTheDocument();

    rerender(<SiteHeader ownerNavigationState="verified" />);

    const expectedLinks = adminNavigationGroups.flatMap(({ items }) => items);
    for (const { href, label } of expectedLinks) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    }
    expect(
      screen.queryByRole("link", { name: "Verify Owner Access" }),
    ).not.toBeInTheDocument();
  });

  it("keeps protected owner links hidden while MFA is required", () => {
    render(<SiteHeader ownerNavigationState="mfa-required" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "OWNER ACCESS" }));

    expect(
      screen.getByRole("link", { name: "Verify Owner Access" }),
    ).toHaveAttribute("href", "/admin");
    expectProtectedAdminLinksHidden();
  });

  it("closes on Escape and returns focus to the menu button", async () => {
    render(<SiteHeader />);
    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(toggle);
    const dialog = screen.getByRole("dialog", { name: "Primary navigation" });

    fireEvent(
      dialog,
      new Event("cancel", { bubbles: false, cancelable: true }),
    );

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on outside click and via the Close control", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const dialog = screen.getByRole("dialog", { name: "Primary navigation" });

    fireEvent.click(dialog);
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(
      screen.getByRole("button", { name: "Open navigation menu" }),
    ).toHaveFocus();
  });

  it("locks background scrolling while open and restores it when closed", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    await waitFor(() => {
      expect(document.documentElement.style.overflow).toBe("hidden");
      expect(document.body.style.overflow).toBe("hidden");
    });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => {
      expect(document.documentElement.style.overflow).toBe("");
      expect(document.body.style.overflow).toBe("");
    });
  });

  it("closes after selecting a route", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    fireEvent.click(screen.getByRole("button", { name: "ARCHIVE" }));
    const dialog = screen.getByRole("dialog", { name: "Primary navigation" });
    const projectsLink = screen.getByRole("link", { name: "PROJECTS" });
    projectsLink.addEventListener(
      "click",
      (event) => event.preventDefault(),
      { once: true },
    );
    fireEvent.click(projectsLink);

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
  });
});

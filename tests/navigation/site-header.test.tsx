import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminNavigationGroups } from "@/features/admin/data";
import { SiteHeader } from "@/components/site-shell/site-header";

const navigation = vi.hoisted(() => ({
  pathname: "/projects",
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ refresh: navigation.refresh }),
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
  expect(
    screen
      .queryAllByRole("link")
      .some((link) => link.getAttribute("href") === "/admin/guestbook"),
  ).toBe(false);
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
  const ownerSessionExpiresAt = new Date(Date.now() + 60_000).toISOString();

  beforeEach(() => {
    navigation.pathname = "/projects";
    navigation.refresh.mockClear();
  });

  it("opens the centered navigation panel from the menu button", async () => {
    render(<SiteHeader />);

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(toggle);

    expect(await screen.findByRole("dialog", { name: "Primary navigation" }))
      .toHaveAttribute("open");
    expect(
      screen.getByRole("heading", { name: "Public Archive" }),
    ).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "EXPLORE" })).toHaveFocus();
  });

  it("shows all existing public navigation links immediately for visitors", async () => {
    render(<SiteHeader />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(
      screen.getByRole("heading", { name: "Public Archive" }),
    ).toBeInTheDocument();

    const expectedArchiveLinks = [
      ["EXPLORE", "/"],
      ["HALL OF FAME", "/hall-of-fame"],
      ["PROJECTS", "/projects"],
      ["SKILLS", "/skills"],
      ["ACHIEVEMENTS", "/achievements"],
      ["CERTIFICATES", "/certificates"],
      ["KNOWLEDGE", "/knowledge"],
      ["PROFILE", "/profile"],
      ["Privacy Preferences", "/privacy-preferences"],
    ];
    for (const [label, href] of expectedArchiveLinks) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    }
    expect(
      screen.queryByRole("button", { name: "PUBLIC ARCHIVE" }),
    ).not.toBeInTheDocument();
    expectProtectedAdminLinksHidden();
  });

  it("supports touch-generated clicks on the menu and category controls", () => {
    render(<SiteHeader />);

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.pointerDown(toggle, { pointerType: "touch" });
    fireEvent.pointerUp(toggle, { pointerType: "touch" });
    fireEvent.click(toggle);

    const projectsLink = screen.getByRole("link", { name: "PROJECTS" });
    fireEvent.pointerDown(projectsLink, { pointerType: "touch" });
    fireEvent.pointerUp(projectsLink, { pointerType: "touch" });
    projectsLink.addEventListener(
      "click",
      (event) => event.preventDefault(),
      { once: true },
    );
    fireEvent.click(projectsLink);
    expect(projectsLink).toHaveAttribute("href", "/projects");
  });

  it("shows public links and a bottom golden button before authentication", () => {
    render(<SiteHeader ownerNavigationState="unauthenticated" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    const ownerAccessLink = screen.getByRole("link", { name: "Owner Access" });
    expect(ownerAccessLink).toHaveAttribute("href", "/admin");
    expect(ownerAccessLink).toHaveAttribute("title", "Owner Access");
    expect(ownerAccessLink.tabIndex).toBe(0);
    expect(ownerAccessLink).toHaveClass(/ownerAccessButton/);
    expect(
      screen.getByRole("heading", { name: "Public Archive" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "OWNER" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PROJECTS" })).toBeInTheDocument();
    expect(ownerAccessLink.parentElement).toHaveClass(/ownerAccessFooter/);
    expect(ownerAccessLink.parentElement?.parentElement?.lastElementChild).toBe(
      ownerAccessLink.parentElement,
    );
    expect(screen.getByRole("link", { name: "PROFILE" })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(
      screen.getByRole("link", { name: "Privacy Preferences" }),
    ).toHaveAttribute("href", "/privacy-preferences");
    expectProtectedAdminLinksHidden();
  });

  it("shows collapsed Public Archive and Owner Access sections after verification", () => {
    render(
      <SiteHeader
        ownerNavigationState="verified"
        ownerNavigationExpiresAt={ownerSessionExpiresAt}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    const publicBranch = screen.getByRole("button", {
      name: "PUBLIC ARCHIVE",
    });
    const ownerBranch = screen.getByRole("button", { name: "OWNER ACCESS" });
    expect(publicBranch).toHaveAttribute("aria-expanded", "false");
    expect(ownerBranch).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("link", { name: "Owner Access" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", {
        name: "PUBLIC ARCHIVE navigation",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "OWNER ACCESS navigation" }),
    ).not.toBeInTheDocument();

    fireEvent.click(ownerBranch);
    const expectedLinks = adminNavigationGroups
      .flatMap(({ items }) => items)
      .map((link) =>
        link.href === "/admin/knowledge"
          ? { ...link, label: "Knowledge Archive" }
          : link,
      );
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
      screen.queryByRole("link", { name: "Owner Access" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "PUBLIC ARCHIVE" }));
    expect(
      screen.getByRole("navigation", {
        name: "PUBLIC ARCHIVE navigation",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PROFILE" })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(
      screen.getByRole("link", { name: "Privacy Preferences" }),
    ).toHaveAttribute("href", "/privacy-preferences");
    expect(
      screen.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("reveals the Owner branch only after authentication state changes after MFA", () => {
    const { rerender } = render(
      <SiteHeader ownerNavigationState="mfa-required" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(screen.getByRole("link", { name: "PROJECTS" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "OWNER ACCESS" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Owner Access" })).toBeInTheDocument();

    rerender(
      <SiteHeader
        ownerNavigationState="verified"
        ownerNavigationExpiresAt={ownerSessionExpiresAt}
      />,
    );
    expect(
      screen.getByRole("button", { name: "PUBLIC ARCHIVE" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "OWNER ACCESS" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Owner Access" }),
    ).not.toBeInTheDocument();

    const expectedLinks = adminNavigationGroups
      .flatMap(({ items }) => items)
      .map((link) =>
        link.href === "/admin/knowledge"
          ? { ...link, label: "Knowledge Archive" }
          : link,
      );
    for (const { label } of expectedLinks) {
      expect(screen.queryByRole("link", { name: label })).not.toBeInTheDocument();
    }
  });

  it("keeps protected owner links hidden while MFA is required", () => {
    render(<SiteHeader ownerNavigationState="mfa-required" />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(screen.getByRole("link", { name: "Owner Access" })).toHaveAttribute("href", "/admin");
    expect(
      screen.queryByRole("button", { name: "OWNER ACCESS" }),
    ).not.toBeInTheDocument();
    expectProtectedAdminLinksHidden();
  });

  it("hides verified owner navigation after its session expires", async () => {
    render(
      <SiteHeader
        ownerNavigationState="verified"
        ownerNavigationExpiresAt={new Date(Date.now() - 1).toISOString()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "OWNER ACCESS" }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Owner Access" })).toHaveAttribute("href", "/admin");
      expect(screen.getByRole("link", { name: "PROJECTS" })).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Dashboard" }),
      ).not.toBeInTheDocument();
    });
  });

  it("refreshes server-derived owner state after route changes and tab returns", () => {
    const { rerender } = render(<SiteHeader />);

    navigation.pathname = "/profile";
    rerender(<SiteHeader />);
    expect(navigation.refresh).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event("visibilitychange"));
    expect(navigation.refresh).toHaveBeenCalledTimes(2);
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

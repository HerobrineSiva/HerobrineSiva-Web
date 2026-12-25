
import { readFileSync } from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";
import { SiteHeader } from "@/components/site-shell/site-header";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";
import { HallOfFamePostCard } from "@/features/hall-of-fame/components/hall-of-fame-post-card";
import { FeatureAreaCard } from "@/features/landing/components/feature-area-card";
import { homepagePreviewAreas } from "@/features/landing/landing-data";
import { ProjectCard } from "@/features/projects/components/project-card";

const mocks = vi.hoisted(() => ({
  pathname: "/",
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ refresh: mocks.refresh }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    onClick,
    className,
    "aria-label": ariaLabel,
    "aria-current": ariaCurrent,
    title,
  }: {
    children: React.ReactNode;
    href: string;
    onClick?: () => void;
    className?: string;
    "aria-label"?: string;
    "aria-current"?: "page" | undefined;
    title?: string;
  }) => (
    <a
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
      className={className}
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
      title={title}
    >
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));

function mockReducedMotion(enabled: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? enabled : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  mocks.pathname = "/";
  mocks.refresh.mockReset();
  mockReducedMotion(false);

  HTMLDialogElement.prototype.showModal = vi.fn(function (
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  });

  HTMLDialogElement.prototype.close = vi.fn(function (
    this: HTMLDialogElement,
  ) {
    this.removeAttribute("open");
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Global Directional Shimmer Reveal System", () => {
  it("does not wrap the root application layout in a full-window shimmer", () => {
    const layoutSource = readFileSync(
      path.resolve(process.cwd(), "src/app/layout.tsx"),
      "utf8",
    );

    expect(layoutSource).not.toContain("RouteShimmerBoundary");
    expect(layoutSource).not.toContain("ShimmerReveal");
  });

  it("reveals live content progressively with ~1100ms default duration and removes the wave mask on completion", async () => {
    vi.useFakeTimers();

    const { container } = render(
      <ShimmerReveal revealKey="card-1">
        <p>Live archive card</p>
      </ShimmerReveal>,
    );

    const wrapper = container.querySelector(".shimmer-reveal");

    expect(wrapper).toHaveAttribute("data-shimmer-state", "revealing");
    expect(screen.getByText("Live archive card")).toBeInTheDocument();

    // Still revealing at 520ms (slower ~1100ms cadence)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(520);
    });

    expect(wrapper).toHaveAttribute("data-shimmer-state", "revealing");

    const wave = container.querySelector(".shimmer-reveal__wave");

    expect(wave).toBeInTheDocument();

    fireEvent.animationEnd(wave!);

    expect(wrapper).toHaveAttribute("data-shimmer-state", "revealed");
    expect(
      container.querySelector(".shimmer-reveal__wave"),
    ).not.toBeInTheDocument();

    // Fallback timeout uses the 1100ms default duration
    const { container: timedContainer, unmount } = render(
      <ShimmerReveal revealKey="card-2">
        <p>Timed card</p>
      </ShimmerReveal>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1180);
    });

    expect(
      timedContainer.querySelector(".shimmer-reveal"),
    ).toHaveAttribute("data-shimmer-state", "revealed");

    unmount();
  });

  it("preserves scroll flex container in navigation drawer while revealing menus and submenus", () => {
    vi.useFakeTimers();

    const expiresAt = new Date(Date.now() + 600_000).toISOString();

    const { container } = render(
      <SiteHeader
        ownerNavigationExpiresAt={expiresAt}
        ownerNavigationState="verified"
      />,
    );

    const menuWrapper = container.querySelector(
      "#primary-navigation-dialog .shimmer-reveal",
    );

    expect(menuWrapper).toHaveAttribute("data-shimmer-state", "idle");
    expect(menuWrapper?.className).toContain("menuShimmer");

    // Rapid open -> submenu -> close -> reopen works cleanly
    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation menu" }),
    );

    expect(menuWrapper).toHaveAttribute("data-shimmer-state", "revealing");

    const wave = container.querySelector(
      "#primary-navigation-dialog .shimmer-reveal__wave",
    );

    expect(wave).toBeInTheDocument();

    fireEvent.animationEnd(wave!);

    expect(menuWrapper).toHaveAttribute("data-shimmer-state", "revealed");

    fireEvent.click(screen.getByRole("button", { name: /PUBLIC ARCHIVE/i }));

    const submenuWrapper = container.querySelector(
      "#primary-navigation-dialog .shimmer-reveal",
    );

    expect(submenuWrapper).toHaveAttribute(
      "data-shimmer-state",
      "revealing",
    );
    expect(submenuWrapper?.className).toContain("menuShimmer");
    expect(
      screen.getByRole("link", { name: /Projects/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(
      container.querySelector("#primary-navigation-dialog .shimmer-reveal"),
    ).toHaveAttribute("data-shimmer-state", "idle");

    // Verify site-header.module.css keeps flex shrinking & vertical scrolling
    const headerCss = readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/site-shell/site-header.module.css",
      ),
      "utf8",
    );

    expect(headerCss).toContain(".menuShimmer");
    expect(headerCss).toContain("min-height: 0");
    expect(headerCss).toContain("overflow: auto");
  });

  it("applies independent shimmer reveals to cards and MFA confirmation modals", () => {
    const { container } = render(
      <>
        <FreshMfaConfirmation
          onCancel={vi.fn()}
          onConfirm={vi.fn(async () => ({ success: true, message: "ok" }))}
          operation="Publish project"
        />

        <ProjectCard
          project={{
            slug: "legacy-archive",
            title: "Legacy Archive",
            summary: "Digital archive",
            overview: "Overview",
            technologies: ["Next.js"],
            categories: ["Web"],
            status: "In progress",
            year: 2026,
            featured: true,
            imageSrc: "/Firefly_RemoveBackground.png",
            imageAlt: "Preview",
          }}
        />

        <HallOfFamePostCard
          post={{
            id: "test-post",
            title: "Test post",
            body: "Test body",
            publishedAt: "2026-01-01",
            images: [],
          }}
          expanded={false}
          onToggle={() => {}}
        />

        <FeatureAreaCard
          area={homepagePreviewAreas[0]}
          index={1}
        />
      </>,
    );

    const reveals = container.querySelectorAll(".shimmer-reveal");

    expect(reveals).toHaveLength(4);

    for (const reveal of reveals) {
      expect(reveal).toHaveAttribute("data-shimmer-state", "revealing");
    }

    expect(screen.getByText("Legacy Archive")).toBeInTheDocument();
    expect(screen.getByText("Publish project")).toBeInTheDocument();
    expect(screen.getByText("Test post")).toBeInTheDocument();

    expect(
      screen.getByText(homepagePreviewAreas[0].description),
    ).toBeInTheDocument();
  });

  it("respects prefers-reduced-motion by revealing immediately with no wave overlay", () => {
    mockReducedMotion(true);

    const { container } = render(
      <ShimmerReveal revealKey="reduced-motion">
        <p>Instant accessible content</p>
      </ShimmerReveal>,
    );

    const wrapper = container.querySelector(".shimmer-reveal");

    expect(wrapper).toHaveAttribute("data-shimmer-state", "revealed");

    expect(
      container.querySelector(".shimmer-reveal__wave"),
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Instant accessible content"),
    ).toBeInTheDocument();
  });
});

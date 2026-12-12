import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PrivacyPreferencesPage from "@/app/privacy-preferences/page";
import {
  PrivacyPreferencesControls,
  WithdrawAndDeleteHistory,
} from "@/features/visitor-intelligence/components/privacy-preferences-controls";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";

const navigation = vi.hoisted(() => ({
  pathname: "/privacy-preferences",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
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

const fetchMock = vi.fn();

beforeEach(() => {
  navigation.pathname = "/privacy-preferences";
  document.cookie =
    "visitor_analytics_consent=; Max-Age=0; Path=/; SameSite=Lax";
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Privacy Preferences", () => {
  it("defaults analytics to enabled without saving a consent cookie", () => {
    render(
      <>
        <PrivacyPreferencesControls />
        <VisitorAnalytics />
      </>,
    );

    expect(screen.getByRole("switch", { name: "Allow Analytics" })).toBeChecked();
    expect(document.cookie).not.toContain("visitor_analytics_consent=");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps a previously declined preference off", () => {
    document.cookie =
      "visitor_analytics_consent=declined; Max-Age=3600; Path=/; SameSite=Lax";

    render(<PrivacyPreferencesControls />);

    expect(screen.getByRole("switch", { name: "Allow Analytics" })).not.toBeChecked();
  });

  it("persists the selected preference only after Save Preferences", () => {
    render(<PrivacyPreferencesControls />);

    const toggle = screen.getByRole("switch", { name: "Allow Analytics" });
    fireEvent.click(toggle);
    expect(document.cookie).not.toContain("visitor_analytics_consent=");

    fireEvent.click(screen.getByRole("button", { name: "Save Preferences" }));

    expect(document.cookie).toContain("visitor_analytics_consent=declined");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preferences saved. Analytics is disabled.",
    );
  });

  it("keeps collection enabled when the first-visit toggle is turned off but not saved", async () => {
    const { rerender } = render(
      <>
        <PrivacyPreferencesControls />
        <VisitorAnalytics />
      </>,
    );

    fireEvent.click(screen.getByRole("switch", { name: "Allow Analytics" }));
    expect(
      screen.getByRole("switch", { name: "Allow Analytics" }),
    ).not.toBeChecked();
    expect(document.cookie).not.toContain("visitor_analytics_consent=");

    navigation.pathname = "/";
    rerender(
      <>
        <PrivacyPreferencesControls />
        <VisitorAnalytics />
      </>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("records an explicitly saved enabled preference on the next trackable page", async () => {
    const { rerender } = render(
      <>
        <PrivacyPreferencesControls />
        <VisitorAnalytics />
      </>,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save Preferences" }));
    expect(document.cookie).toContain("visitor_analytics_consent=accepted");
    expect(fetchMock).not.toHaveBeenCalled();

    navigation.pathname = "/";
    rerender(
      <>
        <PrivacyPreferencesControls />
        <VisitorAnalytics />
      </>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("offers account linking at the existing route", () => {
    render(<PrivacyPreferencesPage />);

    expect(
      screen.getByRole("link", { name: "Review Account Linking" }),
    ).toHaveAttribute("href", "/visitor/link");
  });

  it("disables analytics and reports deletion failures accurately", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    render(<WithdrawAndDeleteHistory />);

    fireEvent.click(
      screen.getByRole("button", { name: "Withdraw and Delete History" }),
    );

    expect(document.cookie).toContain("visitor_analytics_consent=declined");
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Analytics is disabled, but history deletion could not be completed. Please retry.",
      );
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/visitor/page-view",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("reports deletion success only after the server confirms it", async () => {
    render(<WithdrawAndDeleteHistory />);

    fireEvent.click(
      screen.getByRole("button", { name: "Withdraw and Delete History" }),
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Analytics is disabled and this browser's visitor history has been deleted.",
      );
    });
  });
});

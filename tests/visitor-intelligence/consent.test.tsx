import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";

const mocks = vi.hoisted(() => ({
  pathname: "/",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

const fetchMock = vi.fn();

beforeEach(() => {
  mocks.pathname = "/";
  document.cookie =
    "visitor_analytics_consent=; Max-Age=0; Path=/; SameSite=Lax";
  fetchMock.mockReset().mockResolvedValue({ status: 200, ok: true });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Visitor analytics consent controls", () => {
  it("does not collect before consent and starts tracking only after opt-in", async () => {
    render(<VisitorAnalytics />);

    expect(
      screen.getByRole("button", { name: "Allow analytics" }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Allow analytics" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/visitor/identity");
    const body = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    expect(body.path).toBe("/");
    expect(body.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(body).not.toHaveProperty("title");
  });

  it("records the decline preference without sending a page view", async () => {
    render(<VisitorAnalytics />);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    expect(
      await screen.findByText("Analytics declined"),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a safe route template instead of a dynamic path segment", async () => {
    mocks.pathname = "/projects/private-user-id";
    render(<VisitorAnalytics />);
    fireEvent.click(screen.getByRole("button", { name: "Allow analytics" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    expect(body.path).toBe("/projects/[project]");
    expect(JSON.stringify(body)).not.toContain("private-user-id");
  });

  it("retries with the same idempotency key and suppresses Strict Mode rerenders", async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce({ status: 200, ok: true })
      .mockResolvedValueOnce({ status: 503, ok: false })
      .mockResolvedValueOnce({ status: 200, ok: true })
      .mockResolvedValueOnce({ status: 200, ok: true });

    const { rerender } = render(
      <StrictMode>
        <VisitorAnalytics />
      </StrictMode>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Allow analytics" }));
    await act(async () => {});

    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    const firstBody = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    const retryBody = JSON.parse(fetchMock.mock.calls[3]?.[1]?.body as string);
    expect(retryBody).toEqual(firstBody);

    rerender(
      <StrictMode>
        <VisitorAnalytics />
      </StrictMode>,
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("does not retry after consent is withdrawn", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce({ status: 503, ok: false });

    render(<VisitorAnalytics />);
    fireEvent.click(screen.getByRole("button", { name: "Allow analytics" }));
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/visitor/identity");

    fireEvent.click(screen.getByRole("button", { name: "Privacy settings" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Withdraw and delete history" }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
  });
});

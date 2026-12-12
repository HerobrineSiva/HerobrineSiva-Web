import { act, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitorAnalytics } from "@/features/visitor-intelligence/components/visitor-analytics";

const mocks = vi.hoisted(() => ({
  pathname: "/",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

const fetchMock = vi.fn();

function setConsent(consent: "accepted" | "declined") {
  document.cookie = `visitor_analytics_consent=${consent}; Max-Age=3600; Path=/; SameSite=Lax`;
}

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
  vi.restoreAllMocks();
});

describe("Visitor analytics consent", () => {
  it("initializes identity and records a first visit when no preference is saved", async () => {
    const { container } = render(<VisitorAnalytics />);

    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/visitor/identity");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/visitor/page-view");
    expect(document.cookie).not.toContain("visitor_analytics_consent=");
  });

  it("does not collect when consent has been declined", () => {
    setConsent("declined");
    render(<VisitorAnalytics />);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not log an HTTP 503 as an error or retry identity initialization", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue({ status: 503, ok: false });

    render(<VisitorAnalytics />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/visitor/identity");
    expect(error).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledOnce();
  });

  it("tracks a safe page only after accepted consent exists", async () => {
    setConsent("accepted");
    render(<VisitorAnalytics />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/visitor/identity");
    const body = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    expect(body.path).toBe("/");
    expect(body.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(body).not.toHaveProperty("title");
  });

  it("uses a safe route template instead of a dynamic path segment", async () => {
    setConsent("accepted");
    mocks.pathname = "/projects/private-user-id";
    render(<VisitorAnalytics />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const body = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    expect(body.path).toBe("/projects/[project]");
    expect(JSON.stringify(body)).not.toContain("private-user-id");
  });

  it("retries with the same idempotency key and suppresses Strict Mode rerenders", async () => {
    vi.useFakeTimers();
    setConsent("accepted");
    fetchMock
      .mockResolvedValueOnce({ status: 200, ok: true })
      .mockResolvedValueOnce({ status: 500, ok: false })
      .mockResolvedValueOnce({ status: 200, ok: true })
      .mockResolvedValueOnce({ status: 200, ok: true });

    const { rerender } = render(
      <StrictMode>
        <VisitorAnalytics />
      </StrictMode>,
    );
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
});

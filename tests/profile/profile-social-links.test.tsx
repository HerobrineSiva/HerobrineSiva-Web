import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileSocialLinks } from "@/features/profile/components/profile-social-links";

describe("ProfileSocialLinks", () => {
  it("renders link titles with the requested safe external-link presentation", () => {
    render(
      <ProfileSocialLinks
        result={{
          status: "ready",
          links: [
            {
              id: "linkedin",
              label: "LinkedIn",
              platform: "linkedin.com",
              url: "https://www.linkedin.com/in/example",
              sortOrder: 1,
            },
            {
              id: "github",
              label: "GitHub",
              platform: "github.com",
              url: "https://github.com/example",
              sortOrder: 2,
            },
            {
              id: "other",
              label: "Portfolio",
              platform: "example.test",
              url: "https://example.test",
              sortOrder: 3,
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Social links" })).toBeInTheDocument();
    expect(screen.getAllByText("LinkedIn")).toHaveLength(2);
    expect(screen.getAllByText("GitHub")).toHaveLength(2);
    const destinations = screen.getAllByRole("link", { name: "Click here ↗" });
    expect(destinations).toHaveLength(3);
    expect(destinations[0]).toHaveAttribute("href", "https://www.linkedin.com/in/example");
    expect(destinations[0]).toHaveAttribute("target", "_blank");
    expect(destinations[0]).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("handles empty and unavailable social data", () => {
    const { rerender } = render(
      <ProfileSocialLinks result={{ status: "ready", links: [] }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "No public social links have been added yet.",
    );

    rerender(<ProfileSocialLinks result={{ status: "unavailable" }} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Social links are temporarily unavailable.",
    );
  });
});

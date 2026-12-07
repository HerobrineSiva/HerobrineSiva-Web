import { describe, expect, it } from "vitest";
import {
  adminHealthChecks,
  adminModuleTitles,
  adminNavigationGroups,
  adminOverviewStats,
  adminQuickActions,
} from "@/features/admin/data";
import { archiveNavigation, archiveSections } from "@/lib/archive-navigation";

const retiredAdminRoutes = [
  "/admin/activity",
  "/admin/settings",
  "/admin/missions",
  "/admin/learning",
  "/admin/timeline",
  "/admin/resume",
];

const retiredPublicSections = [
  "build",
  "journey",
  "missions",
  "resume-lab",
  "statistics",
  "guestbook",
];

describe("archive navigation", () => {
  it("retires the requested admin modules while keeping Visitor Intelligence at /admin/guestbook", () => {
    type AdminItem = (typeof adminNavigationGroups)[number]["items"][number];
    const adminItems: AdminItem[] = [];
    for (const group of adminNavigationGroups) adminItems.push(...group.items);
    const adminRoutes = adminItems.map(({ href }) => href);
    const adminGroupTitles = adminNavigationGroups.map(({ title }) => title);
    const moduleKeys = Object.keys(adminModuleTitles);

    for (const route of retiredAdminRoutes) expect(adminRoutes).not.toContain(route);
    expect(adminGroupTitles).not.toContain("JOURNEY");
    expect(adminGroupTitles).not.toContain("RESUME");
    expect(adminItems).toContainEqual({
      href: "/admin/guestbook",
      label: "Visitor Intelligence",
    });

    const retiredModuleNames = ["Missions", "Learning", "Timeline", "Resume"];
    for (const moduleName of [
      "activity",
      "settings",
      "missions",
      "learning",
      "timeline",
      "resume",
    ]) {
      expect(moduleKeys).not.toContain(moduleName);
    }
    for (const moduleName of retiredModuleNames) {
      expect(adminOverviewStats.map(({ label }) => label)).not.toContain(moduleName);
    }
    expect(adminHealthChecks.map(({ title }) => title)).not.toContain(
      "Resume needs update",
    );
    expect(adminQuickActions.map(({ label }) => label)).not.toContain(
      "Add Mission",
    );
  });

  it("removes the requested sections from public routes and navigation", () => {
    const publicSlugs = archiveSections.map(({ slug }) => slug);
    const publicLinks = archiveNavigation.map(({ href }) => href);

    for (const slug of retiredPublicSections) {
      expect(publicSlugs).not.toContain(slug);
      expect(publicLinks).not.toContain(`/${slug}`);
    }
    expect(archiveNavigation.map(({ href }) => href)).toContain("/profile");
  });
});

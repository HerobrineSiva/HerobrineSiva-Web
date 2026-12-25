"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  adminNavigationGroups,
  type AdminNavigationLink,
} from "@/features/admin/data";
import {
  adminHomeHref,
  archiveNavigation,
  archiveSections,
} from "@/lib/archive-navigation";
import { PageContainer } from "./page-container";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";
import styles from "./site-header.module.css";

export type OwnerNavigationState =
  | "verified"
  | "mfa-required"
  | "unauthenticated";

type NavigationCategory = {
  id: string;
  label: string;
  links: readonly AdminNavigationLink[];
};

const archiveRoutes = new Set([
  "/",
  ...archiveSections.map(({ slug }) => `/${slug}`),
]);

const publicArchiveLinks: readonly AdminNavigationLink[] = archiveNavigation
  .filter(({ href }) => archiveRoutes.has(href))
  .map((link) =>
    link.href === "/" ? { ...link, label: "EXPLORE" } : link,
  )
  .concat({ href: "/privacy-preferences", label: "Privacy Preferences" });

function getNavigationCategories(
  ownerNavigationState: OwnerNavigationState,
): NavigationCategory[] {
  if (ownerNavigationState !== "verified") {
    return [];
  }

  return [
    {
      id: "public",
      label: "PUBLIC ARCHIVE",
      links: publicArchiveLinks,
    },
    {
      id: "owner",
      label: "OWNER ACCESS",
      links: adminNavigationGroups
        .flatMap(({ items }) => items)
        .map((link) =>
          link.href === "/admin/knowledge"
            ? { ...link, label: "Knowledge Archive" }
            : link,
        ),
    },
  ];
}

export function SiteHeader({
  ownerNavigationState = "unauthenticated",
  ownerNavigationExpiresAt,
}: {
  ownerNavigationState?: OwnerNavigationState;
  ownerNavigationExpiresAt?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [expiredOwnerNavigationExpiresAt, setExpiredOwnerNavigationExpiresAt] =
    useState<string | null>(null);
  const ownerSessionExpiresAt = Date.parse(ownerNavigationExpiresAt ?? "");
  const ownerAccessExpired =
    !Number.isFinite(ownerSessionExpiresAt) ||
    expiredOwnerNavigationExpiresAt === ownerNavigationExpiresAt;
  const ownerAccessVerified =
    ownerNavigationState === "verified" && !ownerAccessExpired;
  const navigationCategories = useMemo(
    () =>
      getNavigationCategories(
        ownerAccessVerified
          ? "verified"
          : ownerNavigationState === "verified"
            ? "unauthenticated"
            : ownerNavigationState,
      ),
    [ownerAccessVerified, ownerNavigationState],
  );
  const activeCategory =
    navigationCategories.find(({ id }) => id === activeCategoryId) ?? null;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstCategoryRef = useRef<HTMLButtonElement>(null);
  const firstPublicLinkRef = useRef<HTMLAnchorElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const categoryButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const previousCategoryId = useRef<string | null>(null);
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (
      ownerNavigationState !== "verified" ||
      !Number.isFinite(ownerSessionExpiresAt)
    ) {
      return;
    }

    const delay = Math.max(ownerSessionExpiresAt - Date.now(), 0);
    const timeout = window.setTimeout(
      () => setExpiredOwnerNavigationExpiresAt(ownerNavigationExpiresAt ?? null),
      delay,
    );
    return () => window.clearTimeout(timeout);
  }, [ownerNavigationExpiresAt, ownerNavigationState, ownerSessionExpiresAt]);

  useEffect(() => {
    if (previousPathname.current === pathname) {
      return;
    }

    previousPathname.current = pathname;
    router.refresh();
  }, [pathname, router]);

  useEffect(() => {
    function refreshOnReturn() {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }

    document.addEventListener("visibilitychange", refreshOnReturn);
    return () =>
      document.removeEventListener("visibilitychange", refreshOnReturn);
  }, [router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!menuOpen || !dialog) {
      return;
    }

    const documentElementOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    const toggle = toggleRef.current;

    if (!dialog.open) {
      dialog.showModal();
    }
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) {
        dialog.close();
      }
      document.documentElement.style.overflow = documentElementOverflow;
      document.body.style.overflow = bodyOverflow;
      toggle?.focus();
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    if (activeCategory) {
      backRef.current?.focus();
    } else if (previousCategoryId.current) {
      const previousCategory = categoryButtonRefs.current.get(
        previousCategoryId.current,
      );
      if (previousCategory) {
        previousCategory.focus();
      } else if (!ownerAccessVerified) {
        firstPublicLinkRef.current?.focus();
      }
    } else if (ownerAccessVerified) {
      firstCategoryRef.current?.focus();
    } else {
      firstPublicLinkRef.current?.focus();
    }
  }, [activeCategory, menuOpen, ownerAccessVerified]);

  function closeMenu() {
    setMenuOpen(false);
    setActiveCategoryId(null);
    previousCategoryId.current = null;
  }

  function openCategory(category: NavigationCategory) {
    previousCategoryId.current = category.id;
    setActiveCategoryId(category.id);
  }

  function returnToCategories() {
    setActiveCategoryId(null);
  }

  return (
    <header className="global-header">
      <PageContainer className="global-header__masthead">
        <Link
          className="archive-brand"
          href="/"
          aria-label="HEROBRINE — THE LEGACY ARCHIVE home"
          onClick={closeMenu}
        >
          <span className="archive-brand__seal" aria-hidden="true">
            H
          </span>
          <span className="archive-brand__wording">
            <span className="archive-brand__name">HEROBRINE</span>
            <span className="archive-brand__descriptor">
              THE LEGACY ARCHIVE
            </span>
          </span>
        </Link>
        <p className="global-header__identity">
          PERSONAL ARCHIVE <strong>HerobrineSiva</strong>
        </p>
        <button
          ref={toggleRef}
          className={styles.toggle}
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-controls="primary-navigation-dialog"
          aria-expanded={menuOpen}
          onClick={() => {
            if (menuOpen) {
              closeMenu();
            } else {
              setActiveCategoryId(null);
              previousCategoryId.current = null;
              setMenuOpen(true);
            }
          }}
        >
          <span className={styles.toggleIcon} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>{menuOpen ? "CLOSE" : "MENU"}</span>
        </button>
      </PageContainer>

      <dialog
        ref={dialogRef}
        id="primary-navigation-dialog"
        className={styles.dialog}
        aria-label="Primary navigation"
        onCancel={(event) => {
          event.preventDefault();
          closeMenu();
        }}
        onClick={(event) => {
          if (
            !(event.target instanceof Node) ||
            !panelRef.current?.contains(event.target)
          ) {
            closeMenu();
          }
        }}
      >
        <div className={styles.dialogContent}>
          <section
            ref={panelRef}
            key={activeCategory?.id ?? "categories"}
            className={styles.panel}
            aria-labelledby="navigation-panel-title"
          >
            <div className={styles.panelHeader}>
              {activeCategory ? (
                <button
                  ref={backRef}
                  className={styles.back}
                  type="button"
                  onClick={returnToCategories}
                >
                  <span aria-hidden="true">←</span> Back
                </button>
              ) : (
                <p className={styles.eyebrow}>THE LEGACY ARCHIVE</p>
              )}
              <button
                className={styles.close}
                type="button"
                onClick={closeMenu}
              >
                Close
              </button>
            </div>

            <ShimmerReveal
              active={menuOpen}
              className={styles.menuShimmer}
              revealKey={`${menuOpen}-${activeCategory?.id ?? "categories"}`}
            >
              <h2 id="navigation-panel-title" className={styles.title}>
                {activeCategory?.label ??
                  (ownerAccessVerified ? "Navigation" : "Public Archive")}
              </h2>

              {activeCategory ? (
                <nav
                  id="navigation-submenu"
                  aria-label={`${activeCategory.label} navigation`}
                  className={styles.links}
                >
                  {activeCategory.links.map(({ href, label }) => (
                    <Link
                      key={href}
                      className={styles.link}
                      href={href}
                      aria-current={
                        pathname === href ||
                        (href !== "/" && pathname.startsWith(`${href}/`))
                          ? "page"
                          : undefined
                      }
                      onClick={closeMenu}
                    >
                      {label}
                      <span aria-hidden="true">↗</span>
                    </Link>
                  ))}
                </nav>
              ) : ownerAccessVerified ? (
                <div className={styles.categories}>
                  {navigationCategories.map((category, index) => {
                    const isCurrentCategory = category.links.some(
                      ({ href }) =>
                        pathname === href ||
                        (href !== "/" && pathname.startsWith(`${href}/`)),
                    );

                    return (
                      <button
                        key={category.id}
                        ref={(element) => {
                          if (element) {
                            categoryButtonRefs.current.set(category.id, element);
                            if (index === 0) firstCategoryRef.current = element;
                          } else {
                            categoryButtonRefs.current.delete(category.id);
                            if (index === 0) firstCategoryRef.current = null;
                          }
                        }}
                        className={styles.category}
                        type="button"
                        aria-current={isCurrentCategory ? "page" : undefined}
                        aria-expanded={activeCategoryId === category.id}
                        onClick={() => openCategory(category)}
                      >
                        <span>{category.label}</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <nav
                  id="navigation-submenu"
                  aria-label="Public Archive navigation"
                  className={styles.links}
                >
                  {publicArchiveLinks.map((link, index) => (
                      <Link
                        key={link.href}
                        ref={index === 0 ? firstPublicLinkRef : undefined}
                        className={styles.link}
                        href={link.href}
                        aria-current={
                          pathname === link.href ||
                          (link.href !== "/" &&
                            pathname.startsWith(`${link.href}/`))
                            ? "page"
                            : undefined
                        }
                        onClick={closeMenu}
                      >
                        {link.label}
                        <span aria-hidden="true">↗</span>
                      </Link>
                    ))}
                </nav>
              )}
            </ShimmerReveal>
            {!ownerAccessVerified && (
              <div className={styles.ownerAccessFooter}>
                <Link
                  className={styles.ownerAccessButton}
                  href={adminHomeHref}
                  aria-label="Owner Access"
                  title="Owner Access"
                  onClick={closeMenu}
                >
                  <span aria-hidden="true" />
                </Link>
              </div>
            )}
          </section>
        </div>
      </dialog>
    </header>
  );
}

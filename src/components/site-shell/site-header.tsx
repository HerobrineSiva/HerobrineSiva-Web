"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  adminDashboardLink,
  adminNavigationGroups,
  type AdminNavigationLink,
} from "@/features/admin/data";
import { archiveNavigation, archiveSections } from "@/lib/archive-navigation";
import { PageContainer } from "./page-container";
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
  ...archiveSections
    .filter(({ slug }) => slug !== "profile")
    .map(({ slug }) => `/${slug}`),
]);

function getNavigationCategories(
  ownerNavigationState: OwnerNavigationState,
): NavigationCategory[] {
  const ownerLinks: AdminNavigationLink[] =
    ownerNavigationState === "verified"
      ? adminNavigationGroups.flatMap(({ items }) => items)
      : [{ ...adminDashboardLink, label: "Verify Owner Access" }];

  return [
    {
      id: "archive",
      label: "ARCHIVE",
      links: archiveNavigation.filter(({ href }) => archiveRoutes.has(href)),
    },
    {
      id: "profile",
      label: "PROFILE",
      links: archiveNavigation.filter(({ href }) => href === "/profile"),
    },
    { id: "owner", label: "OWNER ACCESS", links: ownerLinks },
  ];
}

export function SiteHeader({
  ownerNavigationState = "unauthenticated",
}: {
  ownerNavigationState?: OwnerNavigationState;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const navigationCategories = useMemo(
    () => getNavigationCategories(ownerNavigationState),
    [ownerNavigationState],
  );
  const activeCategory =
    navigationCategories.find(({ id }) => id === activeCategoryId) ?? null;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstCategoryRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const categoryButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const previousCategoryId = useRef<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!menuOpen || !dialog) {
      return;
    }

    const documentElementOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;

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
      toggleRef.current?.focus();
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    if (activeCategory) {
      backRef.current?.focus();
    } else if (previousCategoryId.current) {
      categoryButtonRefs.current.get(previousCategoryId.current)?.focus();
    } else {
      firstCategoryRef.current?.focus();
    }
  }, [activeCategory, menuOpen]);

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

            <h2 id="navigation-panel-title" className={styles.title}>
              {activeCategory?.label ?? "Explore"}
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
            ) : (
              <div className={styles.categories}>
                {navigationCategories.map((category, index) => (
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
                    onClick={() => openCategory(category)}
                  >
                    <span>{category.label}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </dialog>
    </header>
  );
}

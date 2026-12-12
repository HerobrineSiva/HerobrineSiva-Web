"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  getServerVisitorConsent,
  readVisitorConsent,
  subscribeToVisitorConsent,
} from "@/features/visitor-intelligence/consent";
import { enqueueVisitorAnalyticsRequest } from "@/features/visitor-intelligence/request-queue";
import { resolveTrackablePage } from "@/features/visitor-intelligence/routes";

const MAX_TRACK_ATTEMPTS = 3;
const RETRY_DELAY_MS = [500, 1500] as const;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export function VisitorAnalytics() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(
    subscribeToVisitorConsent,
    readVisitorConsent,
    getServerVisitorConsent,
  );
  const lastTrackedKey = useRef<string | null>(null);
  const currentTrackingKey = useRef<string | null>(null);

  useEffect(() => {
    const trackingKey = `${pathname}`;
    const trackablePage = resolveTrackablePage(pathname);
    currentTrackingKey.current =
      consent !== "declined" && trackablePage
        ? trackingKey
        : null;
    if (
      consent === "declined" ||
      !trackablePage ||
      lastTrackedKey.current === trackingKey
    ) {
      if (consent === "declined") {
        lastTrackedKey.current = null;
      }
      return;
    }

    lastTrackedKey.current = trackingKey;
    void enqueueVisitorAnalyticsRequest(async () => {
      let requestId: string;
      try {
        requestId = crypto.randomUUID();
      } catch (error) {
        console.error(
          "Visitor analytics could not create a secure request identifier.",
          error,
        );
        return;
      }

      for (let attempt = 1; attempt <= MAX_TRACK_ATTEMPTS; attempt += 1) {
        if (
          currentTrackingKey.current !== trackingKey ||
          readVisitorConsent() === "declined"
        ) {
          return;
        }

        let failed = false;
        let failure: unknown;
        try {
          const identity = await fetch("/api/visitor/identity", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
          });
          if (identity.status === 204) return;
          if (!identity.ok) {
            if (identity.status === 503) {
              console.warn(
                "Visitor identity initialization is unavailable; this page view was not recorded.",
              );
              return;
            }
            if (identity.status < 500) {
              console.error(
                "Visitor analytics could not prepare this visit.",
                identity.status,
              );
              return;
            }
            failed = true;
            failure = new Error(
              `Visitor identity request failed with status ${identity.status}.`,
            );
          } else {
            const response = await fetch("/api/visitor/page-view", {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ path: trackablePage.path, requestId }),
            });
            if (response.ok) {
              return;
            }
            if (response.status === 503) {
              console.warn(
                "Visitor analytics is unavailable; this page view was not recorded.",
              );
              return;
            }
            if (response.status < 500) {
              console.error(
                "Visitor analytics could not record this visit.",
                response.status,
              );
              return;
            }
            failed = true;
            failure = new Error(
              `Visitor page-view request failed with status ${response.status}.`,
            );
          }
        } catch (error) {
          failed = true;
          failure = error;
        }

        if (failed) {
          if (attempt === MAX_TRACK_ATTEMPTS) {
            console.error("Visitor analytics collection failed.", failure);
            return;
          }
          await wait(RETRY_DELAY_MS[attempt - 1] ?? RETRY_DELAY_MS[1]);
        }
      }
    });
  }, [consent, pathname]);

  return null;
}

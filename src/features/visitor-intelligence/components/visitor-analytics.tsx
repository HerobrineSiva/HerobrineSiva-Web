"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import styles from "@/features/visitor-intelligence/components/visitor-analytics.module.css";
import { resolveTrackablePage } from "@/features/visitor-intelligence/routes";

type Consent = "accepted" | "declined" | null;

const MAX_TRACK_ATTEMPTS = 3;
const RETRY_DELAY_MS = [500, 1500] as const;
const PROMPT_AUTO_COLLAPSE_MS = 12_000;

let requestQueue: Promise<unknown> = Promise.resolve();

function enqueueRequest<T>(operation: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> =>
    typeof navigator !== "undefined" && navigator.locks
      ? await navigator.locks.request("visitor-analytics", operation)
      : await operation();
  const result = requestQueue.then(run, run);
  requestQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function readConsent(): Consent {
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("visitor_analytics_consent="));
  const value = entry?.split("=")[1];
  return value === "accepted" || value === "declined" ? value : null;
}

const consentListeners = new Set<() => void>();

function subscribeToConsent(listener: () => void) {
  consentListeners.add(listener);
  return () => {
    consentListeners.delete(listener);
  };
}

function getServerConsent(): Consent {
  return null;
}

function storeConsent(consent: Exclude<Consent, null>) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `visitor_analytics_consent=${consent}; Max-Age=15552000; Path=/; SameSite=Lax${secure}`;
  consentListeners.forEach((listener) => listener());
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export function VisitorAnalytics() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(
    subscribeToConsent,
    readConsent,
    getServerConsent,
  );
  const [manage, setManage] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notice, setNotice] = useState("");
  const lastTrackedKey = useRef<string | null>(null);
  const currentTrackingKey = useRef<string | null>(null);

  useEffect(() => {
    if (
      consent !== null ||
      collapsed ||
      manage ||
      readConsent() !== null
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setCollapsed(true);
    }, PROMPT_AUTO_COLLAPSE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [collapsed, consent, manage]);

  useEffect(() => {
    const trackingKey = `${pathname}`;
    const trackablePage = resolveTrackablePage(pathname);
    currentTrackingKey.current =
      consent === "accepted" && trackablePage
        ? trackingKey
        : null;
    if (
      consent !== "accepted" ||
      !trackablePage ||
      lastTrackedKey.current === trackingKey
    ) {
      return;
    }

    lastTrackedKey.current = trackingKey;
    void enqueueRequest(async () => {
      let requestId: string;
      try {
        requestId = crypto.randomUUID();
      } catch {
        setNotice("Analytics could not create a secure request identifier.");
        return;
      }

      for (let attempt = 1; attempt <= MAX_TRACK_ATTEMPTS; attempt += 1) {
        if (
          currentTrackingKey.current !== trackingKey ||
          readConsent() !== "accepted"
        ) {
          return;
        }

        let failed = false;
        try {
          const identity = await fetch("/api/visitor/identity", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
          });
          if (identity.status === 204) return;
          if (!identity.ok) {
            if (identity.status < 500) {
              setNotice("Analytics could not prepare this visit.");
              return;
            }
            failed = true;
          } else {
            const response = await fetch("/api/visitor/page-view", {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ path: trackablePage.path, requestId }),
            });
            if (response.ok) {
              setNotice("");
              return;
            }
            if (response.status < 500) {
              setNotice("Analytics could not record this visit.");
              return;
            }
            failed = true;
          }
        } catch {
          failed = true;
        }

        if (failed) {
          if (attempt === MAX_TRACK_ATTEMPTS) {
            setNotice("Analytics is unavailable in this environment.");
            return;
          }
          await wait(RETRY_DELAY_MS[attempt - 1] ?? RETRY_DELAY_MS[1]);
        }
      }
    });
  }, [consent, pathname]);

  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname === "/visitor/link"
  ) {
    return null;
  }

  function chooseConsent(value: Exclude<Consent, null>) {
    storeConsent(value);
    if (value === "declined") {
      currentTrackingKey.current = null;
      lastTrackedKey.current = null;
    }
    setManage(false);
    setCollapsed(false);
    setNotice("");
  }

  async function withdrawAndDelete() {
    storeConsent("declined");
    currentTrackingKey.current = null;
    lastTrackedKey.current = null;
    setManage(false);
    setNotice("Deleting this browser's visitor history…");
    try {
      const response = await enqueueRequest(() =>
        fetch("/api/visitor/page-view", {
          method: "DELETE",
          credentials: "same-origin",
          cache: "no-store",
        }),
      );
      setNotice(
        response.ok
          ? "Consent withdrawn and this browser's visitor history deleted."
          : "Tracking is disabled. History deletion could not be completed; please retry.",
      );
    } catch {
      setNotice("Tracking is disabled. History deletion could not be completed; please retry.");
    }
  }

  const showFullPanel = manage || (consent === null && !collapsed);
  const statusLabel =
    consent === "accepted"
      ? "Analytics allowed"
      : consent === "declined"
        ? "Analytics declined"
        : "Analytics off";

  return (
    <aside className={styles.root} aria-label="Visitor analytics preferences">
      {showFullPanel ? (
        <div className={styles.panel}>
          <p className={styles.eyebrow}>PRIVACY PREFERENCE</p>
          <p className={styles.copy}>
            Optional, first-party analytics records page visits, approximate
            browser/device details, and referral domains only after you opt in.
            No raw IP address or URL query parameters are stored. Read the{" "}
            <Link href="/privacy">privacy notice</Link>.
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={() => chooseConsent("accepted")}>
              Allow analytics
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => chooseConsent("declined")}
            >
              Decline
            </button>
            {(consent !== null || manage) && (
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setManage(false);
                  if (consent === null) setCollapsed(true);
                }}
              >
                Close
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.status}>
          <span>{statusLabel}</span>
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              setManage(true);
            }}
          >
            Privacy settings
          </button>
        </div>
      )}
      {manage && consent === "accepted" && (
        <div className={styles.panel}>
          <p className={styles.copy}>
            Account linking is always optional and requires a separate sign-in
            and confirmation.
          </p>
          <div className={styles.actions}>
            <Link href="/visitor/link">Review account linking</Link>
          </div>
        </div>
      )}
      {manage && (
        <div className={styles.panel}>
          <p className={styles.copy}>
            Remove this browser&apos;s saved visitor history and keep analytics
            disabled. You can retry deletion later if the service is temporarily
            unavailable.
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.secondary}
              onClick={withdrawAndDelete}
            >
              Withdraw and delete history
            </button>
          </div>
        </div>
      )}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
    </aside>
  );
}

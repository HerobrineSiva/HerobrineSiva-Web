"use client";

import { useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import {
  getServerVisitorConsent,
  readVisitorConsent,
  storeVisitorConsent,
  subscribeToVisitorConsent,
} from "@/features/visitor-intelligence/consent";
import { enqueueVisitorAnalyticsRequest } from "@/features/visitor-intelligence/request-queue";
import styles from "@/features/visitor-intelligence/components/privacy-preferences.module.css";

type PreferenceMessage = {
  kind: "status" | "error";
  text: string;
};

export function PrivacyPreferencesControls() {
  const consent = useSyncExternalStore(
    subscribeToVisitorConsent,
    readVisitorConsent,
    getServerVisitorConsent,
  );
  const [draft, setDraft] = useState<boolean | null>(null);
  const [message, setMessage] = useState<PreferenceMessage | null>(null);
  const allowAnalytics = draft ?? consent !== "declined";

  function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    storeVisitorConsent(allowAnalytics ? "accepted" : "declined");
    setDraft(null);
    setMessage({
      kind: "status",
      text: allowAnalytics
        ? "Preferences saved. Analytics is enabled."
        : "Preferences saved. Analytics is disabled.",
    });
  }

  return (
    <div className={styles.controls}>
      <form className={styles.preferenceForm} onSubmit={savePreferences}>
        <label className={styles.toggle} htmlFor="allow-analytics">
          <span>Allow Analytics</span>
          <input
            id="allow-analytics"
            className={styles.switch}
            type="checkbox"
            role="switch"
            checked={allowAnalytics}
            onChange={(event) => {
              setDraft(event.currentTarget.checked);
              setMessage(null);
            }}
          />
        </label>
        <button className={styles.saveButton} type="submit">
          Save Preferences
        </button>
      </form>

      {message && (
        <p
          className={
            message.kind === "error" ? styles.errorMessage : styles.statusMessage
          }
          role={message.kind === "error" ? "alert" : "status"}
          aria-live={message.kind === "error" ? "assertive" : "polite"}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

export function WithdrawAndDeleteHistory() {
  const [message, setMessage] = useState<PreferenceMessage | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function withdrawAndDelete() {
    storeVisitorConsent("declined");
    setDeleting(true);
    setMessage({
      kind: "status",
      text: "Analytics disabled. Deleting this browser's visitor history…",
    });

    try {
      const response = await enqueueVisitorAnalyticsRequest(() =>
        fetch("/api/visitor/page-view", {
          method: "DELETE",
          credentials: "same-origin",
          cache: "no-store",
        }),
      );
      setMessage(
        response.ok
          ? {
              kind: "status",
              text: "Analytics is disabled and this browser's visitor history has been deleted.",
            }
          : {
              kind: "error",
              text: "Analytics is disabled, but history deletion could not be completed. Please retry.",
            },
      );
    } catch (error) {
      console.error("Visitor history deletion request failed.", error);
      setMessage({
        kind: "error",
        text: "Analytics is disabled, but history deletion could not be completed. Please retry.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className={styles.controls}>
      <button
        className={styles.deleteButton}
        type="button"
        disabled={deleting}
        onClick={() => void withdrawAndDelete()}
      >
        {deleting ? "Deleting…" : "Withdraw and Delete History"}
      </button>

      {message && (
        <p
          className={
            message.kind === "error" ? styles.errorMessage : styles.statusMessage
          }
          role={message.kind === "error" ? "alert" : "status"}
          aria-live={message.kind === "error" ? "assertive" : "polite"}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

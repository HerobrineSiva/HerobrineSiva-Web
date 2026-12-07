"use client";

import { useActionState } from "react";
import {
  linkVisitorHistoryAction,
  type VisitorLinkState,
} from "@/features/visitor-intelligence/server/actions";
import styles from "@/features/visitor-intelligence/components/visitor-link.module.css";

const initialState: VisitorLinkState = { status: "idle", message: "" };

export function VisitorLinkForm() {
  const [state, action, pending] = useActionState(
    linkVisitorHistoryAction,
    initialState,
  );

  return (
    <form action={action} className={styles.form}>
      <label>
        <input type="checkbox" name="confirmLink" required />
        I understand this links the history collected on this browser to my
        authenticated account.
      </label>
      <p>
        This is optional. No email address or Google profile data is stored.
        The account link records only the account identifier, provider, and
        linking time.
      </p>
      <button type="submit" disabled={pending}>
        {pending ? "Linking…" : "Link this visitor history"}
      </button>
      {state.message && (
        <p role={state.status === "error" ? "alert" : "status"}>{state.message}</p>
      )}
    </form>
  );
}

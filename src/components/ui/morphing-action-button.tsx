"use client";

import { useMemo, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type MorphingActionState = "idle" | "processing" | "completed";

export type MorphingActionButtonProps = {
  state: MorphingActionState;
  idleLabel: string;
  completedLabel: string;
  processingLabel?: string;
  progress?: number | null;
  variant?: "primary" | "ghost";
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
  name?: string;
  value?: string;
};

export function MorphingActionButton({
  state,
  idleLabel,
  completedLabel,
  processingLabel,
  progress = null,
  variant = "primary",
  type = "button",
  disabled = false,
  onClick,
  className,
  ariaLabel,
  name,
  value,
}: MorphingActionButtonProps) {
  const isProcessing = state === "processing";
  const isCompleted = state === "completed";
  const hasDeterminateProgress =
    isProcessing &&
    typeof progress === "number" &&
    Number.isFinite(progress) &&
    progress >= 0 &&
    progress <= 100;

  const trackStyle = useMemo<CSSProperties | undefined>(() => {
    if (!hasDeterminateProgress) return undefined;
    return {
      ["--morph-progress" as string]: `${Math.round(progress)}%`,
    };
  }, [hasDeterminateProgress, progress]);

  const activeText = isCompleted ? completedLabel : idleLabel;
  const accessibleLabel = isProcessing
    ? (processingLabel ?? idleLabel)
    : (ariaLabel ?? activeText);

  return (
    <span className="morph-btn-slot" data-morph-state={state}>
      <button
        aria-busy={isProcessing}
        aria-label={accessibleLabel}
        className={cn(
          "admin-action-button morph-btn",
          variant === "ghost" && "admin-action-button--ghost",
          className,
        )}
        data-morph-state={state}
        data-progress-mode={
          isProcessing
            ? hasDeterminateProgress
              ? "determinate"
              : "indeterminate"
            : "none"
        }
        disabled={disabled || isProcessing || isCompleted}
        name={name}
        onClick={onClick}
        style={trackStyle}
        type={type}
        value={value}
      >
        <span className="morph-btn__label" aria-hidden={isProcessing}>
          {activeText}
        </span>
        <span className="morph-btn__track" aria-hidden="true">
          <span
            className={cn(
              "morph-btn__fill",
              !hasDeterminateProgress &&
                isProcessing &&
                "morph-btn__fill--indeterminate",
            )}
          />
        </span>
        <span className="admin-visually-hidden" aria-live="polite">
          {isProcessing
            ? (processingLabel ?? `${idleLabel} in progress`)
            : isCompleted
              ? completedLabel
              : ""}
        </span>
      </button>
    </span>
  );
}

"use client";

import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type ShimmerElement = "div" | "section" | "article" | "li" | "nav" | "span";

export type ShimmerRevealProps = {
  children: ReactNode;
  className?: string;
  revealKey?: string | number | null;
  active?: boolean;
  durationMs?: number;
  as?: ShimmerElement;
  style?: CSSProperties;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ShimmerReveal({
  children,
  className,
  revealKey = "default",
  active = true,
  durationMs,
  as = "div",
  style,
}: ShimmerRevealProps) {
  const triggerKey = `${String(revealKey)}:${active ? "1" : "0"}`;
  const [completedKey, setCompletedKey] = useState<string | null>(() =>
    prefersReducedMotion() || !active ? triggerKey : null,
  );

  const isRevealing = active && completedKey !== triggerKey && !prefersReducedMotion();
  const effectiveDurationMs =
    typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : 1100;

  useEffect(() => {
    if (!active) {
      return;
    }

    if (prefersReducedMotion()) {
      const frame = window.requestAnimationFrame(() => {
        setCompletedKey(triggerKey);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const timeout = window.setTimeout(() => {
      setCompletedKey(triggerKey);
    }, effectiveDurationMs + 80);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [active, effectiveDurationMs, triggerKey]);

  const rootStyle = useMemo<CSSProperties | undefined>(() => {
    if (!durationMs) return style;
    return {
      ...style,
      ["--shimmer-duration" as string]: `${effectiveDurationMs}ms`,
    };
  }, [durationMs, effectiveDurationMs, style]);

  const Component = as;
  const state = !active ? "idle" : isRevealing ? "revealing" : "revealed";

  return (
    <Component
      className={cn("shimmer-reveal", className)}
      data-shimmer-state={state}
      style={rootStyle}
    >
      <div className="shimmer-reveal__content">
        {children}
      </div>
      {isRevealing && (
        <span
          aria-hidden="true"
          className="shimmer-reveal__wave"
          key={`wave-${triggerKey}`}
          onAnimationEnd={() => setCompletedKey(triggerKey)}
        />
      )}
    </Component>
  );
}

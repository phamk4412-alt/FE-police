import { useEffect, useState } from "react";
import type { Incident } from "../../../types/incident";

export interface PriorityCountdown {
  isPriorityActive: boolean;
  isExpandedActive: boolean;
  prioritySecondsLeft: number;
  windowSecondsLeft: number;
  declinedByMe: boolean;
}

/**
 * Tinh dong ho dem nguoc 10s -> 0s dua tren priorityExpiresAt & serverNow (bu lech dong ho client/server).
 */
export function usePriorityCountdown(incident: Pick<
  Incident,
  "dispatchPhase" | "isPriorityForMe" | "priorityExpiresAt" | "dispatchWindowExpiresAt" | "serverNow" | "declinedByMe"
> | null): PriorityCountdown {
  const phase = incident?.dispatchPhase ?? null;
  const isPriorityForMe = Boolean(incident?.isPriorityForMe);
  const priorityExpiresAt = incident?.priorityExpiresAt ?? null;
  const dispatchWindowExpiresAt = incident?.dispatchWindowExpiresAt ?? null;
  const serverNow = incident?.serverNow ?? null;
  const declinedByMe = Boolean(incident?.declinedByMe);

  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const hasTimer = Boolean(
    (phase === "primary_exclusive" && priorityExpiresAt)
    || (phase === "expanded" && dispatchWindowExpiresAt),
  );

  useEffect(() => {
    const syncTimer = window.setTimeout(() => {
      const current = Date.now();
      if (serverNow) {
        const parsed = Date.parse(serverNow);
        if (Number.isFinite(parsed)) setClockOffset(parsed - current);
      }
      setNow(current);
    }, 0);
    const interval = hasTimer ? window.setInterval(() => setNow(Date.now()), 250) : undefined;
    return () => {
      window.clearTimeout(syncTimer);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [serverNow, hasTimer]);

  const serverTime = now + clockOffset;
  const priorityMs = priorityExpiresAt ? Date.parse(priorityExpiresAt) - serverTime : 0;
  const windowMs = dispatchWindowExpiresAt ? Date.parse(dispatchWindowExpiresAt) - serverTime : 0;

  const prioritySecondsLeft = Number.isFinite(priorityMs) && priorityMs > 0 ? Math.ceil(priorityMs / 1000) : 0;
  const windowSecondsLeft = Number.isFinite(windowMs) && windowMs > 0 ? Math.ceil(windowMs / 1000) : 0;

  const isPriorityActive = phase === "primary_exclusive" && isPriorityForMe && prioritySecondsLeft > 0;
  const isExpandedActive = (phase === "expanded" || (phase === "primary_exclusive" && prioritySecondsLeft === 0)) && windowSecondsLeft > 0;

  return {
    isPriorityActive,
    isExpandedActive,
    prioritySecondsLeft,
    windowSecondsLeft,
    declinedByMe,
  };
}

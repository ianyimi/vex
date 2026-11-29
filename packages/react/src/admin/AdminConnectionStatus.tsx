"use client";

import type { ReactNode } from "react";

import { VEX_CONNECTION_STATES, type VexConnectionState, type VexConnectionStatus } from "../hooks/useVexConnectionStatus";
import { Icon, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui";
import { cn } from "../utils/cn";

/** Props of {@link AdminConnectionStatus}, and of every `admin.components.connectionStatus` override. */
export interface AdminConnectionStatusProps {
  /** `useVexConnectionStatus()`'s value, read once by the top bar. */
  status: VexConnectionStatus;
  /** Positioning classes from the top bar. */
  className?: string;
}

const stateLabels: Record<VexConnectionState, string> = {
  connecting: "Connecting…",
  connected: "Connected",
  reconnecting: "Reconnecting…",
  offline: "Offline",
};

const dotClasses: Record<VexConnectionState, string> = {
  connecting: "bg-muted-foreground/60",
  connected: "bg-green-600 dark:bg-green-500",
  reconnecting: "bg-primary motion-safe:animate-pulse",
  offline: "bg-destructive",
};

/**
 * The admin top bar's connection pill: a status dot and a label (Connecting… / Connected /
 * Reconnecting… / Offline). While writes are pending on a dropped socket the dot becomes a warning
 * icon with a tooltip giving the count.
 *
 * Zero layout shift: every label is rendered into the same grid cell and only the active one is
 * visible, so the pill is always as wide as its longest label and a state change never moves its
 * neighbours. The active label is centred within that shared cell, beside the dot. While
 * connected, a translucent ring pulses out of the dot to show the page is live. Below
 * `lg` the label collapses to the dot alone, the same breakpoint the bar's
 * sign-out label and user name use. A visually hidden `role="status"` region, outside the tooltip
 * wrapper so it stays mounted, carries the label at every width and announces each change; being
 * absolutely positioned, it takes no flex gap in the bar.
 *
 * @param props - See {@link AdminConnectionStatusProps}.
 * @returns The pill and its live region.
 */
export function AdminConnectionStatus(props: AdminConnectionStatusProps): ReactNode {
  const { state, pendingWriteCount } = props.status;
  const showsWarning = props.status.hasUnsavedWrites && state !== "connected";
  const warningText = `${pendingWriteCount} ${pendingWriteCount === 1 ? "change" : "changes"} not saved yet`;

  const pill = (
    <span
      data-slot="connection-status"
      data-state={state}
      // Focusable only while the warning tooltip exists, so keyboard users can open it.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={showsWarning ? 0 : undefined}
      className={cn(
        "relative inline-flex h-7 items-center gap-2 rounded-full border px-2.5 text-xs whitespace-nowrap text-muted-foreground lg:px-6",
        props.className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative flex size-3.5 shrink-0 items-center justify-center lg:absolute lg:left-1.5"
      >
        {showsWarning ? (
          <Icon name="TriangleAlert" size={14} className="text-destructive" />
        ) : (
          <>
            {state === "connected" ? (
              <span
                data-slot="connection-status-pulse"
                className="absolute size-2 rounded-full bg-green-500/50 motion-safe:animate-ping motion-safe:[animation-duration:1.6s]"
              />
            ) : null}
            <span className={cn("relative size-2 rounded-full", dotClasses[state])} />
          </>
        )}
      </span>
      <span aria-hidden="true" className="hidden justify-items-center lg:grid">
        {VEX_CONNECTION_STATES.map((candidate) => (
          <span key={candidate} className={cn("[grid-area:1/1]", candidate === state ? "visible" : "invisible")}>
            {stateLabels[candidate]}
          </span>
        ))}
      </span>
    </span>
  );

  return (
    <>
      {showsWarning ? (
        <TooltipProvider delay={200}>
          <Tooltip>
            <TooltipTrigger render={pill} />
            <TooltipContent>{warningText}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        pill
      )}
      <span role="status" className="sr-only">
        {showsWarning ? `${stateLabels[state]}, ${warningText}` : stateLabels[state]}
      </span>
    </>
  );
}

"use client";

import { useEffect, useRef } from "react";

type Target = () => HTMLElement | null;

const visible = (element: HTMLElement) =>
  element.isConnected && element.checkVisibility();

/**
 * Keeps keyboard and screen-reader users in place when the focused element goes
 * away: a completed task moves to the (collapsed) Completed list, a deleted task
 * disappears, a sheet closes over a row that moved. Before such a change, call the
 * returned function with candidate targets in order of preference; after the next
 * render that left focus on nothing, the first visible candidate gets it. A request
 * that is not needed within a few seconds is dropped.
 */
export function useFocusKeeper() {
  const pending = useRef<{ targets: Target[]; until: number } | null>(null);

  // Runs after every render of the owner: that is when rows move or disappear.
  useEffect(() => {
    const request = pending.current;
    if (!request) return;
    if (Date.now() > request.until) {
      pending.current = null;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    pending.current = null;
    for (const target of request.targets) {
      const element = target();
      if (element && visible(element)) {
        if (
          !element.matches("button, a, input, select, textarea, [tabindex]")
        ) {
          element.setAttribute("tabindex", "-1");
        }
        element.focus();
        return;
      }
    }
  });

  return (targets: Target[]) => {
    pending.current = { targets, until: Date.now() + 3000 };
  };
}

/** The element with this data attribute value (task ids are uuids, safe in a selector). */
export const byData =
  (attribute: string, value: string): Target =>
  () =>
    document.querySelector<HTMLElement>(`[${attribute}="${value}"]`);

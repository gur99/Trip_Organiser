"use client";

import {
  Backpack,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const SECTIONS = [
  { segment: null, key: "overview", icon: LayoutDashboard },
  { segment: "equipment", key: "equipment", icon: Backpack },
  { segment: "map", key: "map", icon: MapIcon },
  { segment: "tasks", key: "tasks", icon: ListChecks },
  { segment: "participants", key: "participants", icon: Users },
  { segment: "settings", key: "settings", icon: Settings },
] as const;

/**
 * Trip sections as horizontally scrollable tabs, the same at every width.
 * - Fades at either edge show that more tabs are hidden in that direction.
 * - On devices with a precise pointer, arrow buttons scroll as well (touch users
 *   swipe; keyboard users Tab through the links, which scroll into view).
 * - The current section is always scrolled into view.
 * Logical sides throughout, so everything mirrors in RTL.
 */
export function TripSectionNav({ tripId }: { tripId: string }) {
  const t = useTranslations("trip.sections");
  const segment = useSelectedLayoutSegment();
  const scrollerRef = useRef<HTMLUListElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);
  const hasScrolled = useRef(false);
  const [edges, setEdges] = useState({ start: false, end: false });

  // Which edges have hidden tabs. scrollLeft is negative in RTL, so use magnitudes.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      const offset = Math.abs(scroller.scrollLeft);
      const max = scroller.scrollWidth - scroller.clientWidth;
      setEdges({ start: offset > 1, end: offset < max - 1 });
    };
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, []);

  // Keep the current tab visible, also after navigating between sections. Only the
  // tab strip scrolls (scrollIntoView would scroll the page too). Rect deltas and
  // scrollBy are both physical, so this works the same in LTR and RTL.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const link = activeRef.current;
    if (!scroller || !link) return;
    const box = scroller.getBoundingClientRect();
    const tab = link.getBoundingClientRect();
    const margin = 40; // clear of the edge fades
    let delta = 0;
    if (tab.left < box.left + margin) delta = tab.left - box.left - margin;
    else if (tab.right > box.right - margin)
      delta = tab.right - box.right + margin;
    if (delta !== 0) {
      scroller.scrollBy({
        left: delta,
        behavior: hasScrolled.current ? "smooth" : "instant",
      });
    }
    hasScrolled.current = true;
  }, [segment]);

  function scrollBy(direction: "start" | "end") {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const rtl = getComputedStyle(scroller).direction === "rtl";
    const amount = scroller.clientWidth * 0.6;
    const sign = (direction === "end" ? 1 : -1) * (rtl ? -1 : 1);
    scroller.scrollBy({ left: sign * amount, behavior: "smooth" });
  }

  return (
    <nav
      aria-label={t("label")}
      data-testid="trip-sections"
      className="sticky top-14 z-20 -mx-4 border-b bg-background/95 backdrop-blur"
    >
      <div className="relative">
        <ul
          ref={scrollerRef}
          className="flex snap-x scroll-px-10 [scrollbar-width:none] gap-1 overflow-x-auto px-4 [&::-webkit-scrollbar]:hidden"
        >
          {SECTIONS.map(({ segment: target, key, icon: Icon }) => {
            const active = segment === target;
            const href =
              target === null
                ? `/trips/${tripId}`
                : `/trips/${tripId}/${target}`;
            return (
              <li key={key} className="shrink-0 snap-start">
                <Link
                  ref={active ? activeRef : undefined}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {t(key)}
                </Link>
              </li>
            );
          })}
        </ul>

        <EdgeHint
          side="start"
          visible={edges.start}
          onClick={() => scrollBy("start")}
        />
        <EdgeHint
          side="end"
          visible={edges.end}
          onClick={() => scrollBy("end")}
        />
      </div>
    </nav>
  );
}

/** A fade (and, for mouse users, an arrow button) at an edge with hidden tabs. */
function EdgeHint({
  side,
  visible,
  onClick,
}: {
  side: "start" | "end";
  visible: boolean;
  onClick: () => void;
}) {
  const Icon = side === "start" ? ChevronLeft : ChevronRight;
  return (
    <div
      aria-hidden
      data-testid={`trip-sections-more-${side}`}
      data-visible={visible}
      className={cn(
        "pointer-events-none absolute inset-y-0 flex w-12 items-center transition-opacity",
        side === "start"
          ? "start-0 justify-start bg-linear-to-r from-background to-transparent rtl:bg-linear-to-l"
          : "end-0 justify-end bg-linear-to-l from-background to-transparent rtl:bg-linear-to-r",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onClick}
        className={cn(
          "hidden size-8 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-foreground pointer-fine:flex",
          visible && "pointer-events-auto",
        )}
      >
        <Icon aria-hidden className="size-4 rtl:-scale-x-100" />
      </button>
    </div>
  );
}

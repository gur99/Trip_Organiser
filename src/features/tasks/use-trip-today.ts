"use client";

import { useEffect, useState } from "react";

import type { IsoDate } from "@/domain/calendar-date";
import { todayInTimeZone } from "@/domain/trip-status";

/**
 * Today's date in the trip's time zone (overdue and due-soon are computed in it).
 * The first render uses the server's date, so hydration matches; afterwards it is
 * re-checked every minute and when the tab becomes visible, so a list left open
 * across midnight moves its tasks to Overdue on time.
 */
export function useTripToday(timeZone: string, serverToday: IsoDate): IsoDate {
  const [today, setToday] = useState(serverToday);

  useEffect(() => {
    const update = () => setToday(todayInTimeZone(timeZone, new Date()));
    update();
    const timer = setInterval(update, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [timeZone]);

  return today;
}

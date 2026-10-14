"use client";

import { useSelectedLayoutSegment } from "next/navigation";

/**
 * Shows the photo hero on the trip's Overview and the compact title bar on every
 * other section. Both are rendered on the server; this only picks one.
 */
export function TripHeaderSwitch({
  hero,
  compact,
}: {
  hero: React.ReactNode;
  compact: React.ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  return <>{segment === null ? hero : compact}</>;
}

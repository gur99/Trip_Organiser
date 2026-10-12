"use client";

import { Direction } from "radix-ui";

import type { Direction as TextDirection } from "@/domain/locale";

/** Tells Radix primitives (menus, sliders, tabs…) which way the UI flows. */
export function DirectionProvider({
  dir,
  children,
}: {
  dir: TextDirection;
  children: React.ReactNode;
}) {
  return <Direction.Provider dir={dir}>{children}</Direction.Provider>;
}

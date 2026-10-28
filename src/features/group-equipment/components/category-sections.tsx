"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { IconSquare } from "@/components/ui/icon-square";
import {
  EQUIPMENT_CATEGORIES,
  type ItemCategory,
} from "@/domain/equipment-categories";

import { categoryStyle } from "../category-style";

/**
 * Equipment lists grouped by category, shared by group (M5) and personal (M6)
 * equipment: one section per built-in category in its fixed order, then custom
 * labels (user content, sorted for the user's locale), then items with no category.
 */

/** A list section: one built-in category, one custom label, or no category. */
export interface Section<T> {
  key: string;
  category: ItemCategory;
  items: T[];
}

/** Built-in categories in their fixed order, then custom labels, then no category. */
export function sectionsOf<T extends { category: ItemCategory }>(
  items: T[],
  locale: string,
): Section<T>[] {
  const builtin = new Map<string, T[]>();
  const custom = new Map<string, T[]>();
  const none: T[] = [];
  for (const item of items) {
    if (item.category?.kind === "builtin") {
      builtin.set(item.category.key, [
        ...(builtin.get(item.category.key) ?? []),
        item,
      ]);
    } else if (item.category?.kind === "custom") {
      custom.set(item.category.label, [
        ...(custom.get(item.category.label) ?? []),
        item,
      ]);
    } else {
      none.push(item);
    }
  }
  return [
    ...EQUIPMENT_CATEGORIES.flatMap((key) => {
      const list = builtin.get(key);
      return list
        ? [{ key, category: { kind: "builtin", key } as const, items: list }]
        : [];
    }),
    ...[...custom.keys()]
      .sort((a, b) => a.localeCompare(b, locale))
      .map((label) => ({
        key: `custom:${label}`,
        category: { kind: "custom", label } as const,
        items: custom.get(label)!,
      })),
    ...(none.length ? [{ key: "none", category: null, items: none }] : []),
  ];
}

export function CategorySection({
  category,
  children,
}: {
  category: ItemCategory;
  children: React.ReactNode;
}) {
  const t = useTranslations("equipment.categories");
  const id = useId();
  const style = categoryStyle(category);
  const count = Array.isArray(children) ? children.length : 1;
  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl border bg-card p-3 shadow-soft md:p-4"
    >
      <h3
        id={id}
        className="flex items-center gap-3 px-2 pt-1 pb-2 font-semibold"
      >
        <IconSquare icon={style.icon} tone={style.tone} size="sm" />
        {category?.kind === "custom" ? (
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <bdi>{category.label}</bdi>
          </span>
        ) : (
          t(category ? category.key : "none")
        )}
        <span className="rounded-full bg-muted px-2 py-0.5 text-caption text-muted-foreground tabular-nums">
          {count}
        </span>
      </h3>
      <ul className="flex flex-col divide-y">{children}</ul>
    </section>
  );
}

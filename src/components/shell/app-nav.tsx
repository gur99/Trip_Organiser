"use client";

import { Luggage, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", labelKey: "trips", icon: Luggage },
  { href: "/settings", labelKey: "settings", icon: Settings },
] as const;

/** "My trips" stays current inside every trip, too. */
function isActive(pathname: string, href: string) {
  return href === "/"
    ? pathname === "/" || pathname.startsWith("/trips/")
    : pathname.startsWith(href);
}

/**
 * Primary navigation, rendered as a start-side rail on tablet/desktop and as a
 * bottom tab bar on phones (within thumb reach).
 */
export function AppNav({ variant }: { variant: "sidebar" | "bottom" }) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("label")}
      data-testid={`nav-${variant}`}
      className={cn(
        variant === "sidebar"
          ? "hidden md:block"
          : "fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden",
      )}
    >
      <ul
        className={cn(
          variant === "sidebar"
            ? "flex flex-col gap-1"
            : "mx-auto grid max-w-md grid-cols-2",
        )}
      >
        {NAV_ITEMS.map(({ href, labelKey, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center rounded-xl focus-ring transition-colors",
                  variant === "sidebar"
                    ? "min-h-11 gap-3 px-3 text-sm font-medium"
                    : // A short indicator bar on top of the active tab, plus a teal label.
                      "min-h-16 flex-col justify-center gap-1 text-caption font-medium before:absolute before:top-0 before:h-0.75 before:w-10 before:rounded-b-full",
                  active
                    ? variant === "sidebar"
                      ? "bg-primary-tint font-semibold text-primary-strong"
                      : "font-semibold text-primary before:bg-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon
                  aria-hidden
                  className="size-5 shrink-0"
                  strokeWidth={active ? 2.25 : 1.75}
                />
                <span>{t(labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

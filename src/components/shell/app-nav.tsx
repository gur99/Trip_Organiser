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
          : "fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden",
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
                  "flex items-center rounded-lg font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  variant === "sidebar"
                    ? "min-h-10 gap-3 px-3 text-sm"
                    : "min-h-14 flex-col justify-center gap-1 text-xs",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
                  active && variant === "sidebar" && "bg-primary/10",
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span>{t(labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

import Link from "next/link";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "signIn", href: "/sign-in" },
  { key: "signUp", href: "/sign-up" },
] as const;

/**
 * "Sign in | Create account" styled as a segmented control. They are two links to
 * separate routes (not tabs), so the current one is marked with aria-current.
 */
export function AuthSwitch({ current }: { current: "signIn" | "signUp" }) {
  const t = useTranslations("auth.switcher");
  return (
    <nav aria-label={t("label")}>
      <ul className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {ITEMS.map(({ key, href }) => {
          const active = key === current;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-lg px-3 text-sm focus-ring transition-colors",
                  active
                    ? "bg-card font-semibold text-primary-strong shadow-xs"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

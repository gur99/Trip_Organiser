import { MapPinned } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

import { AppNav } from "./app-nav";

function Brand() {
  const t = useTranslations("common");
  return (
    <Link
      href="/"
      className="flex items-center gap-2 rounded-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <MapPinned aria-hidden className="size-6 text-primary" />
      <span>{t("appName")}</span>
    </Link>
  );
}

/**
 * Mobile-first application frame. Uses logical properties only, so the same
 * markup mirrors correctly between LTR and RTL.
 */
export function AppShell({
  user,
  children,
}: {
  user: { name: string; avatar: React.ReactNode };
  children: React.ReactNode;
}) {
  const t = useTranslations("common");

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-background px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:ring-3 focus:ring-ring/50"
      >
        {t("skipToContent")}
      </a>

      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-e bg-sidebar px-3 py-4 md:flex">
          <div className="px-3">
            <Brand />
          </div>
          <AppNav variant="sidebar" />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur">
            <div className="md:invisible">
              <Brand />
            </div>
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Link
                href="/settings"
                aria-label={t("accountLink", { name: user.name })}
                className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {user.avatar}
                <bdi className="hidden max-w-32 truncate text-sm font-medium lg:inline">
                  {user.name}
                </bdi>
              </Link>
            </div>
          </header>

          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-24 outline-none md:pb-10"
          >
            {children}
          </main>
        </div>
      </div>

      <AppNav variant="bottom" />
    </>
  );
}

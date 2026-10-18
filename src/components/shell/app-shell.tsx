import Link from "next/link";
import { useTranslations } from "next-intl";

import { Brand } from "@/components/brand/brand";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";

import { AppNav } from "./app-nav";

/**
 * Mobile-first application frame on the sand canvas: an opaque white header (bars
 * stay opaque so teal labels keep their contrast over any content scrolling below),
 * a white start-side rail from `md`, and bottom tabs on phones. Uses logical
 * properties only, so the same markup mirrors correctly between LTR and RTL.
 * Pages set their own reading width inside the `max-w-6xl` canvas.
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
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 font-medium shadow-raised focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      >
        {t("skipToContent")}
      </a>

      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-e bg-sidebar px-4 py-3 md:flex">
          <Brand href="/" className="px-2" />
          <AppNav variant="sidebar" />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card px-4 md:justify-end md:px-6">
            <Brand href="/" compact="phone" className="md:hidden" />
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Link
                href="/settings"
                aria-label={t("accountLink", { name: user.name })}
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full focus-ring"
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
            className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 outline-none md:px-6 md:pt-8 md:pb-12 lg:px-8"
          >
            {children}
          </main>
        </div>
      </div>

      <AppNav variant="bottom" />
    </>
  );
}

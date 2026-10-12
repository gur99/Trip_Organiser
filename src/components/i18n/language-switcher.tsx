"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { LOCALE_NAMES, SUPPORTED_LOCALES } from "@/domain/locale";
import { setLocale } from "@/lib/i18n/actions";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations("language");
  const currentLocale = useLocale();
  const [isPending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("switcherLabel")}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border bg-background p-0.5",
        className,
      )}
    >
      {SUPPORTED_LOCALES.map((locale) => {
        const isCurrent = locale === currentLocale;
        return (
          <Button
            key={locale}
            type="button"
            size="sm"
            variant={isCurrent ? "secondary" : "ghost"}
            lang={locale}
            aria-pressed={isCurrent}
            disabled={isPending}
            onClick={() => {
              if (!isCurrent) startTransition(() => setLocale(locale));
            }}
          >
            {LOCALE_NAMES[locale]}
          </Button>
        );
      })}
    </div>
  );
}

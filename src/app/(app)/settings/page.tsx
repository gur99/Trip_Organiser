import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default function SettingsPage() {
  const t = useTranslations("settings");

  return (
    <section aria-labelledby="settings-title" className="flex flex-col gap-6">
      <h1 id="settings-title" className="text-2xl font-semibold">
        {t("title")}
      </h1>

      <div className="flex flex-col gap-3 rounded-2xl border p-4">
        <h2 className="font-medium">{t("languageTitle")}</h2>
        <LanguageSwitcher className="self-start" />
        <p className="text-sm text-muted-foreground">{t("languageHint")}</p>
      </div>
    </section>
  );
}

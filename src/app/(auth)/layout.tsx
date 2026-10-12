import { MapPinned } from "lucide-react";
import { useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";

/** Frame for sign-in, sign-up and password pages: brand, language, one centered card. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-dvh flex-col bg-sidebar">
      <header className="flex h-14 items-center justify-between gap-4 px-4">
        <span className="flex items-center gap-2 font-semibold">
          <MapPinned aria-hidden className="size-6 text-primary" />
          {t("appName")}
        </span>
        <LanguageSwitcher />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        {children}
      </main>
    </div>
  );
}

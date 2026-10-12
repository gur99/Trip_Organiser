import { MapPinned } from "lucide-react";
import { useTranslations } from "next-intl";

/** First-run frame: no app navigation until the profile is set up. */
export default function OnboardingLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-dvh flex-col bg-sidebar">
      <header className="flex h-14 items-center px-4">
        <span className="flex items-center gap-2 font-semibold">
          <MapPinned aria-hidden className="size-6 text-primary" />
          {t("appName")}
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        {children}
      </main>
    </div>
  );
}

import { Backpack, MapPinned, Users } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";

import { Brand } from "@/components/brand/brand";
import alpineLake from "@/assets/images/alpine-lake.webp";

const BENEFITS = [
  { icon: Users, title: "planTitle", body: "planBody" },
  { icon: Backpack, title: "gearTitle", body: "gearBody" },
  { icon: MapPinned, title: "routeTitle", body: "routeBody" },
] as const;

/**
 * Frame for the authentication and onboarding pages.
 * - Phones: brand bar, a short photo band with the headline, then the card.
 * - From `lg`: a split screen, with the card on the start side and a photo panel
 *   with the headline and three benefits on the end side.
 * One <Image> serves both layouts (grid areas move it), so phones never download a
 * second copy. Text on the photo always sits on an ink scrim (>= 4.5:1); the
 * benefits sit on an almost opaque white card. Photos are never mirrored.
 */
export function AuthFrame({
  headerEnd,
  children,
}: {
  headerEnd?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTranslations("auth.panel");

  return (
    <div className="grid min-h-dvh grid-rows-[auto_auto_1fr] [grid-template-areas:'header'_'photo'_'main'] lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'header_photo'_'main_photo']">
      <header className="flex h-16 items-center justify-between gap-4 px-4 [grid-area:header] sm:px-6">
        <Brand />
        {headerEnd}
      </header>

      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 pt-4 pb-10 [grid-area:main] sm:pt-6 lg:py-10">
        {children}
      </main>

      <aside
        aria-labelledby="auth-panel-title"
        className="px-4 [grid-area:photo] sm:px-6 lg:sticky lg:top-0 lg:h-dvh lg:p-3"
      >
        <div className="relative isolate flex h-36 flex-col justify-end overflow-hidden rounded-3xl bg-primary-strong p-5 sm:h-44 lg:h-full lg:p-10 xl:p-12">
          <Image
            src={alpineLake}
            alt=""
            fill
            placeholder="blur"
            fetchPriority="high"
            loading="eager"
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="-z-10 object-cover object-[50%_40%]"
          />
          {/* Ink scrim from the bottom: the text area stays at >= 70 % ink. */}
          <div
            aria-hidden
            className="absolute inset-0 -z-10 bg-linear-to-t from-scrim/85 via-scrim/60 via-50% to-scrim/0 lg:via-scrim/75 lg:via-55% lg:to-scrim/10"
          />
          <h2
            id="auth-panel-title"
            className="max-w-md text-h1 font-bold text-white lg:text-display-lg"
          >
            {t("headline")}
          </h2>
          <p className="mt-3 hidden max-w-md text-lg text-white lg:block">
            {t("body")}
          </p>
          <ul className="mt-8 hidden max-w-lg flex-col gap-4 rounded-2xl bg-card/95 p-5 text-card-foreground shadow-raised lg:flex">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary-strong"
                >
                  <Icon className="size-5" />
                </span>
                <div className="flex flex-col">
                  <span className="font-semibold">{t(title)}</span>
                  <span className="text-sm text-muted-foreground">
                    {t(body)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

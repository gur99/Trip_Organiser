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
 * Immersive frame for the authentication and onboarding pages: the owner's alpine
 * image fills the whole screen, and the form sits on a frosted-glass card above it.
 *
 * Readability:
 * - The card is `surface-frosted` (90 % white + blur, with darker muted text, links
 *   and outlines inside), so it passes contrast even over a black backdrop.
 * - White text on the photo always sits on an ink gradient: >= 70 % ink behind the
 *   desktop headline and body (4.5:1), >= 60 % behind the large phone headline.
 * - Brand and language controls sit on opaque or frosted pills, never bare.
 *
 * Layout: phones and tablets stack header, a short headline and the card; from `lg`
 * the card sits on the start side and the headline at the bottom of the end side,
 * with three benefit tiles from `xl` (they are too cramped at 1024 px). Grid areas move the one headline element, so the DOM
 * order (header, main, aside) stays the same. Photos are never mirrored.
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
    <div className="relative isolate min-h-dvh">
      {/* The photo and its overlays cover the whole page, however tall it grows. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-primary-strong">
        <Image
          src={alpineLake}
          alt=""
          fill
          placeholder="blur"
          fetchPriority="high"
          loading="eager"
          sizes="100vw"
          className="object-cover object-[50%_35%]"
        />
        {/* Phones/tablets: darker at the top, behind the headline. */}
        <div className="absolute inset-0 bg-linear-to-b from-scrim/75 via-scrim/35 via-35% to-scrim/25 lg:hidden" />
        {/* Desktop: a light wash, darker at the bottom, behind the headline. */}
        <div className="absolute inset-0 hidden bg-linear-to-t from-scrim/88 via-scrim/70 via-45% to-scrim/10 to-85% lg:block" />
      </div>

      <div className="mx-auto grid min-h-dvh w-full max-w-7xl grid-rows-[auto_auto_1fr] [grid-template-areas:'header'_'aside'_'main'] lg:grid-cols-[minmax(0,28rem)_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-16 lg:px-8 lg:[grid-template-areas:'header_header'_'main_aside']">
        <header className="flex h-16 items-center justify-between gap-3 px-4 [grid-area:header] sm:h-20 sm:px-6 lg:px-0">
          <span className="flex min-h-11 items-center rounded-full surface-frosted px-3 shadow-soft">
            <Brand compact="narrow" />
          </span>
          {headerEnd ? (
            <div className="rounded-lg shadow-soft">{headerEnd}</div>
          ) : null}
        </header>

        <main className="mx-auto flex w-full max-w-md flex-col justify-start px-4 pt-2 pb-10 [grid-area:main] sm:px-6 lg:mx-0 lg:justify-center lg:px-0 lg:py-12">
          {children}
        </main>

        <aside
          aria-labelledby="auth-panel-title"
          className="mx-auto w-full max-w-md px-4 pt-4 pb-6 [grid-area:aside] sm:px-6 sm:pt-8 lg:mx-0 lg:flex lg:max-w-xl lg:flex-col lg:justify-end lg:justify-self-end lg:px-0 lg:pt-0 lg:pb-14"
        >
          <h2
            id="auth-panel-title"
            className="text-h1 font-bold text-white drop-shadow-sm sm:text-display lg:text-display-lg"
          >
            {t("headline")}
          </h2>
          <p className="mt-3 hidden max-w-md text-lg text-white lg:block">
            {t("body")}
          </p>
          <ul className="mt-8 hidden gap-3 xl:grid xl:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li
                key={title}
                className="flex flex-col gap-2 rounded-2xl border border-white/60 surface-frosted p-4 shadow-frosted"
              >
                <span
                  aria-hidden
                  className="flex size-9 items-center justify-center rounded-xl bg-primary-tint text-primary-strong"
                >
                  <Icon className="size-5" />
                </span>
                <span className="font-semibold">{t(title)}</span>
                <span className="text-sm text-muted-foreground">{t(body)}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { DirectionProvider } from "@/components/i18n/direction-provider";
import { Toaster } from "@/components/ui/sonner";
import { getDirection } from "@/domain/locale";

import "./globals.css";

// One family that covers both Latin and Hebrew keeps rhythm consistent across languages.
const rubik = Rubik({
  variable: "--font-sans",
  subsets: ["latin", "hebrew"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return {
    title: { default: t("appName"), template: `%s · ${t("appName")}` },
    description: t("tagline"),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The on-screen keyboard shrinks the layout viewport (Android Chrome), so bottom
  // sheets and sticky action bars stay above the keyboard instead of behind it.
  interactiveWidget: "resizes-content",
  // The sand canvas (--background).
  themeColor: "#faf7f2",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const dir = getDirection(locale);
  const t = await getTranslations("common");

  // lang/dir are rendered on the server, so the first paint already has the right direction.
  return (
    <html
      lang={locale}
      dir={dir}
      className={`${rubik.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <NextIntlClientProvider>
          <DirectionProvider dir={dir}>
            {children}
            <Toaster
              dir={dir}
              containerAriaLabel={t("notifications")}
              closeLabel={t("closeNotification")}
            />
          </DirectionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

import Link from "next/link";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import { BrandMark } from "./brand-mark";

/** The mark and the product name. A link home when `href` is given. */
export function Brand({
  href,
  className,
  tone = "default",
  compact,
}: {
  href?: string;
  className?: string;
  /**
   * On narrow screens show only the mark (the name stays readable to screen
   * readers): "phone" below 420 px (app header, next to the avatar), "narrow" below
   * 360 px (auth header).
   */
  compact?: "phone" | "narrow";
  /** "inverse" for use over photos and gradients (white text). */
  tone?: "default" | "inverse";
}) {
  const t = useTranslations("common");
  const content = (
    <>
      <BrandMark />
      <span
        className={cn(
          "text-base font-bold tracking-tight whitespace-nowrap rtl:tracking-normal",
          compact === "phone" && "max-[419px]:sr-only",
          compact === "narrow" && "max-[359px]:sr-only",
          tone === "inverse" ? "text-white" : "text-foreground",
        )}
      >
        {t("appName")}
      </span>
    </>
  );
  const classes = cn("flex items-center gap-2.5", className);

  return href ? (
    <Link href={href} className={cn(classes, "min-h-11 rounded-lg focus-ring")}>
      {content}
    </Link>
  ) : (
    <span className={classes}>{content}</span>
  );
}

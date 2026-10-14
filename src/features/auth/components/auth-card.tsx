import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Shared card for the authentication and onboarding pages: a frosted-glass surface
 * over the full-screen photo (see AuthFrame for the contrast reasoning).
 */
export function AuthCard({
  title,
  subtitle,
  icon: Icon,
  switcher,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  /** A welcoming icon above the title (onboarding). */
  icon?: LucideIcon;
  /** The Sign in | Create account switch, shown above the title. */
  switcher?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="auth-title"
      className="flex w-full flex-col gap-6 rounded-3xl border border-white/60 surface-frosted p-5 shadow-frosted sm:p-8"
    >
      {switcher}
      <header className={cn("flex flex-col gap-1.5", Icon && "items-start")}>
        {Icon ? (
          <span
            aria-hidden
            className="relative mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary-tint text-primary-strong"
          >
            <span className="absolute -end-1 -top-1 size-3 rounded-full bg-accent-coral-soft" />
            <Icon className="size-7" strokeWidth={1.75} />
          </span>
        ) : null}
        <h1 id="auth-title" className="text-h1 font-bold md:text-h1-lg">
          {title}
        </h1>
        {subtitle ? <p className="text-muted-foreground">{subtitle}</p> : null}
      </header>
      {children}
      {footer ? (
        <footer className="border-t border-foreground/10 pt-5 text-sm text-muted-foreground">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}

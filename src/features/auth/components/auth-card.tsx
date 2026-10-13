/** Shared frame for the authentication pages. */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="auth-title"
      className="flex w-full flex-col gap-6 rounded-2xl border bg-background p-6 shadow-sm"
    >
      <header className="flex flex-col gap-1">
        <h1 id="auth-title" className="text-2xl font-semibold">
          {title}
        </h1>
        {subtitle ? <p className="text-muted-foreground">{subtitle}</p> : null}
      </header>
      {children}
      {footer ? (
        <footer className="text-sm text-muted-foreground">{footer}</footer>
      ) : null}
    </section>
  );
}

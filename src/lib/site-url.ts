import "server-only";

/**
 * The public origin of the app, used in links inside Auth emails and OAuth
 * redirects. Read from configuration (never from request headers), so a forged
 * Host header cannot redirect users to another site.
 */
export function siteUrl(path = "/"): string {
  const origin = (process.env.SITE_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  return `${origin}${path}`;
}

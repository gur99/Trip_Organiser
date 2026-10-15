import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

const nextConfig: NextConfig = {
  // Cache Components is intentionally off: the interface language comes from a
  // per-user cookie and drives <html lang dir>, so every page is rendered per request.
  reactCompiler: true,
  poweredByHeader: false,
  // Invitation links carry a secret token in their path: keep it out of the dev
  // server's request log. (Production does not log requests; hosting access logs
  // must be configured separately, see docs/security.md.)
  logging: {
    incomingRequests: { ignore: [/^\/invite\//] },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);

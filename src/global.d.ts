import type { Locale } from "@/domain/locale";

import type messages from "../messages/en.json";

// Typed translation keys: using a key that is missing from en.json is a compile error.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}

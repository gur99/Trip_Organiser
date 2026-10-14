import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { AuthFrame } from "@/features/auth/components/auth-frame";

/** Frame for sign-in, sign-up and password pages: brand, language, one card. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <AuthFrame headerEnd={<LanguageSwitcher />}>{children}</AuthFrame>;
}

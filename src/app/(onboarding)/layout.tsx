import { AuthFrame } from "@/features/auth/components/auth-frame";

/**
 * First-run frame: no app navigation until the profile is set up. The language
 * switcher lives inside the onboarding form, where it is one of the questions.
 */
export default function OnboardingLayout({ children }: LayoutProps<"/">) {
  return <AuthFrame>{children}</AuthFrame>;
}

import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  HOME_PATH,
  SESSION_ENDED_PATH,
  signInPathFor,
} from "@/domain/auth-routes";
import { AuthCard } from "@/features/auth/components/auth-card";
import { OnboardingForm } from "@/features/profile/components/onboarding-form";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  // The heading already names the app, so skip the "· Trip Organizer" suffix.
  return { title: { absolute: t("title") } };
}

export default async function OnboardingPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect(
      (await getCurrentUser())
        ? SESSION_ENDED_PATH
        : signInPathFor("/onboarding"),
    );
  }
  if (profile.onboarded) redirect(HOME_PATH);

  const t = await getTranslations("onboarding");
  return (
    <AuthCard icon={Compass} title={t("title")} subtitle={t("subtitle")}>
      <OnboardingForm displayName={profile.displayName} />
    </AuthCard>
  );
}

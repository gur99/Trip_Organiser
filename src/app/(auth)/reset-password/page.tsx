import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { AuthCard } from "@/features/auth/components/auth-card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { getCurrentProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.reset");
  return { title: t("title") };
}

/** Reached from the recovery email (which signs the user in) or while signed in. */
export default async function ResetPasswordPage() {
  const t = await getTranslations("auth.reset");
  // The profile is only visible to an active session (RLS), so a revoked or
  // missing session shows the "link expired" message instead of the form.
  const profile = await getCurrentProfile();

  if (!profile) {
    return (
      <AuthCard title={t("linkInvalidTitle")} subtitle={t("linkInvalidBody")}>
        <Button asChild size="lg" className="h-11">
          <Link href="/forgot-password">{t("requestNew")}</Link>
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("title")}>
      <ResetPasswordForm />
    </AuthCard>
  );
}

import { MailOpen, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { SIGN_IN_PATH } from "@/domain/auth-routes";
import { INVITE_PATH } from "@/domain/invite";
import { AuthCard } from "@/features/auth/components/auth-card";
import { JoinInviteForm } from "@/features/membership/components/join-invite-form";
import { readInviteCookie } from "@/features/membership/invite-cookie";
import { getCurrentUser, requireOnboardedProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("invite");
  return {
    title: t("title"),
    referrer: "no-referrer",

    robots: { index: false, follow: false },
  };
}

/**
 * Where an invitation link lands, with the token already moved into an httpOnly
 * cookie. Shows generic text only: nothing about the trip is revealed before the
 * visitor joins, and every bad link looks the same.
 */
export default async function InvitePage() {
  const t = await getTranslations("invite");
  const signedIn = Boolean(await getCurrentUser());
  // Revoked sessions go to sign-in; new accounts finish onboarding, which returns here.
  if (signedIn) await requireOnboardedProfile(INVITE_PATH);
  const hasInvite = Boolean(await readInviteCookie());

  if (!hasInvite) {
    return (
      <AuthCard
        title={t("invalid.title")}
        subtitle={t("invalid.body")}
        icon={MailOpen}
      >
        <Button asChild className="w-full">
          {signedIn ? (
            <Link href="/">{t("invalid.home")}</Link>
          ) : (
            <Link href={SIGN_IN_PATH}>{t("invalid.signIn")}</Link>
          )}
        </Button>
      </AuthCard>
    );
  }

  if (!signedIn) {
    return (
      <AuthCard
        title={t("guest.title")}
        subtitle={t("guest.body")}
        icon={Users}
      >
        <div className="flex flex-col gap-3">
          <Button asChild className="w-full">
            <Link
              href={`${SIGN_IN_PATH}?next=${encodeURIComponent(INVITE_PATH)}`}
            >
              {t("guest.signIn")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/sign-up">{t("guest.createAccount")}</Link>
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t("join.title")} subtitle={t("join.body")} icon={Users}>
      <JoinInviteForm />
    </AuthCard>
  );
}

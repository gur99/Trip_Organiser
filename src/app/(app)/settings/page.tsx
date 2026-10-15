import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { KeyRound, Languages, LogOut, UserRound } from "lucide-react";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { SectionCard } from "@/components/ui/card";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { AvatarUploader } from "@/features/profile/components/avatar-uploader";
import { DisplayNameForm } from "@/features/profile/components/display-name-form";
import { getAvatarUrl } from "@/lib/auth/avatar-url";
import { getCurrentUser, requireOnboardedProfile } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const profile = await requireOnboardedProfile("/settings");
  const [user, avatarUrl] = await Promise.all([
    getCurrentUser(),
    getAvatarUrl(profile.avatarPath),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-h1 font-bold md:text-h1-lg">{t("title")}</h1>

      <SectionCard
        id="settings-profile"
        title={t("profileTitle")}
        icon={UserRound}
      >
        <AvatarUploader
          userId={profile.id}
          displayName={profile.displayName}
          avatarUrl={avatarUrl}
        />
        <DisplayNameForm displayName={profile.displayName} />
        <dl className="flex flex-col gap-1.5 border-t pt-4">
          <dt className="text-sm font-semibold">{t("emailLabel")}</dt>
          <dd
            id="settings-email"
            dir="ltr"
            className="text-start text-muted-foreground"
          >
            {user?.email}
          </dd>
        </dl>
      </SectionCard>

      <SectionCard
        id="settings-language"
        title={t("languageTitle")}
        icon={Languages}
      >
        <LanguageSwitcher className="self-start" />
        <p className="text-sm text-muted-foreground">{t("languageHint")}</p>
      </SectionCard>

      <SectionCard
        id="settings-password"
        title={t("passwordTitle")}
        icon={KeyRound}
      >
        <ChangePasswordForm />
      </SectionCard>

      <SectionCard
        id="settings-account"
        title={t("accountTitle")}
        icon={LogOut}
        tone="neutral"
      >
        <div>
          <SignOutButton />
        </div>
      </SectionCard>
    </div>
  );
}

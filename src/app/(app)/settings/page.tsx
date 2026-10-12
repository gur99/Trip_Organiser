import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/i18n/language-switcher";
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

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-2xl border p-4"
    >
      <h2 id={id} className="font-medium">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const profile = await requireOnboardedProfile("/settings");
  const [user, avatarUrl] = await Promise.all([
    getCurrentUser(),
    getAvatarUrl(profile.avatarPath),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>

      <Section id="settings-profile" title={t("profileTitle")}>
        <AvatarUploader
          userId={profile.id}
          displayName={profile.displayName}
          avatarUrl={avatarUrl}
        />
        <DisplayNameForm displayName={profile.displayName} />
        <dl className="flex flex-col gap-1.5">
          <dt className="text-sm font-medium">{t("emailLabel")}</dt>
          <dd
            id="settings-email"
            dir="ltr"
            className="text-start text-muted-foreground"
          >
            {user?.email}
          </dd>
        </dl>
      </Section>

      <Section id="settings-language" title={t("languageTitle")}>
        <LanguageSwitcher className="self-start" />
        <p className="text-sm text-muted-foreground">{t("languageHint")}</p>
      </Section>

      <Section id="settings-password" title={t("passwordTitle")}>
        <ChangePasswordForm />
      </Section>

      <Section id="settings-account" title={t("accountTitle")}>
        <div>
          <SignOutButton />
        </div>
      </Section>
    </div>
  );
}

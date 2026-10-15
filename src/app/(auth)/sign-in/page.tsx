import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { FormAlert } from "@/components/forms/form-alert";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthSwitch } from "@/features/auth/components/auth-switch";
import { ClearStaleSession } from "@/features/auth/components/clear-stale-session";
import { GoogleButton } from "@/features/auth/components/google-button";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signIn");
  return { title: t("title") };
}

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const t = await getTranslations("auth");
  const { next, error, reason } = await searchParams;
  const nextPath = typeof next === "string" ? next : undefined;

  return (
    <AuthCard
      title={t("signIn.title")}
      subtitle={t("signIn.subtitle")}
      switcher={<AuthSwitch current="signIn" />}
      footer={
        <>
          {t("signIn.noAccount")}{" "}
          <Link
            href="/sign-up"
            className="font-medium text-primary hover:underline"
          >
            {t("signIn.createAccount")}
          </Link>
        </>
      }
    >
      {reason === "password-changed" ? (
        <FormAlert variant="success">{t("signIn.passwordChanged")}</FormAlert>
      ) : null}
      {reason === "session-ended" ? (
        <>
          <FormAlert variant="success">{t("signIn.sessionEnded")}</FormAlert>
          <ClearStaleSession />
        </>
      ) : null}
      {error === "oauth" ? (
        <FormAlert variant="error">{t("errors.oauthFailed")}</FormAlert>
      ) : null}
      <GoogleButton next={nextPath} />
      <SignInForm next={nextPath} />
    </AuthCard>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthSwitch } from "@/features/auth/components/auth-switch";
import { GoogleButton } from "@/features/auth/components/google-button";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signUp");
  return { title: t("title") };
}

export default async function SignUpPage() {
  const t = await getTranslations("auth");

  return (
    <AuthCard
      title={t("signUp.title")}
      subtitle={t("signUp.subtitle")}
      switcher={<AuthSwitch current="signUp" />}
      footer={
        <>
          {t("signUp.haveAccount")}{" "}
          <Link
            href="/sign-in"
            className="font-medium text-primary hover:underline"
          >
            {t("signUp.signInLink")}
          </Link>
        </>
      }
    >
      <GoogleButton />
      <SignUpForm />
    </AuthCard>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AuthCard } from "@/features/auth/components/auth-card";
import { ConfirmLinkForm } from "@/features/auth/components/confirm-link-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.confirm");
  return { title: t("title") };
}

/**
 * Landing page for links in Auth emails. Verification happens only when the user
 * presses the button, so link scanners cannot consume the one-time token.
 */
export default async function ConfirmPage({
  searchParams,
}: PageProps<"/auth/confirm">) {
  const t = await getTranslations("auth.confirm");
  const params = await searchParams;
  const tokenHash =
    typeof params.token_hash === "string" ? params.token_hash : "";
  const type = typeof params.type === "string" ? params.type : "";
  const next = typeof params.next === "string" ? params.next : "";
  const isRecovery = type === "recovery";

  return (
    <AuthCard
      title={isRecovery ? t("recoveryTitle") : t("title")}
      subtitle={isRecovery ? t("recoveryBody") : t("body")}
    >
      <ConfirmLinkForm tokenHash={tokenHash} type={type} next={next} />
    </AuthCard>
  );
}

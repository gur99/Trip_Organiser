import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { signOut } from "../actions";

export function SignOutButton() {
  const t = useTranslations("settings");
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline">
        <LogOut aria-hidden className="rtl:-scale-x-100" />
        {t("signOut")}
      </Button>
    </form>
  );
}

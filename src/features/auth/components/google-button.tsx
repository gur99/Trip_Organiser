import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { signInWithGoogle } from "../actions";

/** Shown only when Google sign-in is configured (NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true). */
export function GoogleButton({ next }: { next?: string }) {
  const t = useTranslations("auth");
  if (process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED !== "true") return null;

  return (
    <>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next ?? ""} />
        <Button
          type="submit"
          variant="outline"
          size="lg"
          className="h-11 w-full"
        >
          {t("continueWithGoogle")}
        </Button>
      </form>
      <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t("or")}
      </p>
    </>
  );
}

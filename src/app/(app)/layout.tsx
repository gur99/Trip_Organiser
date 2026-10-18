import { AppShell } from "@/components/shell/app-shell";
import { UserAvatar } from "@/features/profile/components/user-avatar";
import { getAvatarUrl } from "@/lib/auth/avatar-url";
import { requireOnboardedProfile } from "@/lib/auth/session";
import { QueryProvider } from "@/lib/query/query-provider";

/** Everything inside requires a signed-in user who has finished onboarding. */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const profile = await requireOnboardedProfile("/");
  const avatarUrl = await getAvatarUrl(profile.avatarPath);

  return (
    <QueryProvider>
      <AppShell
        user={{
          name: profile.displayName,
          avatar: <UserAvatar name={profile.displayName} url={avatarUrl} />,
        }}
      >
        {children}
      </AppShell>
    </QueryProvider>
  );
}

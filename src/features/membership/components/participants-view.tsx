"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Crown,
  DoorOpen,
  EllipsisVertical,
  Link2,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { richTags } from "@/components/i18n/rich-text";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusPill } from "@/components/ui/status-pill";
import { UserAvatar } from "@/features/profile/components/user-avatar";
import { createClient } from "@/lib/supabase/client";

import {
  leaveTrip,
  removeParticipant,
  revokeInvite,
  transferOwnership,
} from "../actions";
import { markIntentionalExit } from "../intentional-exit";
import {
  fetchActiveInvites,
  fetchParticipants,
  type InviteLink,
  type Participant,
  tripKeys,
} from "../participants";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { InviteDialog } from "./invite-dialog";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The Participants section. Data comes from the client cache (seeded by the server
 * render, refetched through RLS when the trip's membership signal moves, on focus
 * and on reconnect). Owner-only controls follow the role in that data, so they
 * appear or disappear live after an ownership transfer; the database enforces
 * every rule regardless of what is shown.
 */
export function ParticipantsView({
  tripId,
  myUserId,
  initialParticipants,
  initialInvites,
}: {
  tripId: string;
  myUserId: string;
  initialParticipants: Participant[];
  initialInvites: InviteLink[];
}) {
  const t = useTranslations("participants");
  const { data: participants = initialParticipants } = useQuery({
    queryKey: tripKeys.participants(tripId),
    queryFn: () => fetchParticipants(createClient(), tripId),
    initialData: initialParticipants,
  });
  const isOwner = participants.some(
    (person) => person.userId === myUserId && person.role === "owner",
  );
  const { data: invites = [] } = useQuery({
    queryKey: tripKeys.invites(tripId),
    queryFn: () => fetchActiveInvites(createClient(), tripId),
    initialData: initialInvites,
    enabled: isOwner,
  });

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @3xl:items-start">
        <SectionCard
          id="participants-title"
          title={t("title")}
          icon={Users}
          description={t("count", { count: participants.length })}
          action={
            isOwner ? (
              <div className="hidden @sm:block">
                <InviteDialog tripId={tripId} />
              </div>
            ) : null
          }
        >
          {isOwner ? (
            <div className="@sm:hidden">
              <InviteDialog
                tripId={tripId}
                trigger={
                  <Button type="button" className="w-full">
                    <UserPlus aria-hidden />
                    {t("invite.open")}
                  </Button>
                }
              />
            </div>
          ) : null}
          <ul className="flex flex-col divide-y" data-testid="participants">
            {participants.map((person) => (
              <ParticipantRow
                key={person.userId}
                tripId={tripId}
                person={person}
                isMe={person.userId === myUserId}
                canManage={isOwner && person.userId !== myUserId}
              />
            ))}
          </ul>
          {isOwner && participants.length === 1 ? (
            <div className="flex flex-col items-start gap-3 rounded-xl bg-primary-tint/60 p-4">
              <p className="font-semibold">{t("alone.title")}</p>
              <p className="text-sm text-muted-foreground">{t("alone.body")}</p>
            </div>
          ) : null}
        </SectionCard>

        <div className="flex flex-col gap-6">
          {isOwner ? (
            <InviteLinksCard tripId={tripId} invites={invites} />
          ) : null}
          {isOwner ? (
            <SectionCard
              id="owner-note-title"
              title={t("ownerNote.title")}
              icon={ShieldCheck}
              description={t("ownerNote.body")}
            >
              {null}
            </SectionCard>
          ) : (
            <LeaveTripCard tripId={tripId} />
          )}
        </div>
      </div>
    </div>
  );
}

function ParticipantRow({
  tripId,
  person,
  isMe,
  canManage,
}: {
  tripId: string;
  person: Participant;
  isMe: boolean;
  canManage: boolean;
}) {
  const t = useTranslations("participants");
  const tRoles = useTranslations("trips.roles");
  const queryClient = useQueryClient();
  const router = useRouter();
  const [dialog, setDialog] = useState<"transfer" | "remove" | null>(null);
  const name = person.displayName;

  function refreshMembership() {
    void queryClient.invalidateQueries({
      queryKey: tripKeys.participants(tripId),
    });
    void queryClient.invalidateQueries({ queryKey: tripKeys.invites(tripId) });
    router.refresh();
  }

  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <UserAvatar
        name={name}
        url={person.avatarUrl}
        className="size-10 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2">
          <span dir="auto" className="truncate font-semibold">
            {name}
          </span>
          {isMe ? (
            <span className="text-sm text-muted-foreground">({t("you")})</span>
          ) : null}
        </p>
        {person.email ? (
          // LTR so a long address loses its end, not its beginning; aligned to
          // the start side of the row in both directions.
          <p
            dir="ltr"
            className="truncate text-sm text-muted-foreground rtl:text-end"
          >
            {person.email}
          </p>
        ) : null}
      </div>
      <StatusPill tone={person.role === "owner" ? "primary" : "neutral"}>
        {tRoles(person.role)}
      </StatusPill>
      {canManage ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("manage", { name })}
              >
                <EllipsisVertical aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setDialog("transfer")}>
                <Crown aria-hidden />
                {t("makeOwner")}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDialog("remove")}
              >
                <UserMinus aria-hidden />
                {t("remove")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ConfirmActionDialog
            open={dialog === "transfer"}
            onOpenChange={(open) => setDialog(open ? "transfer" : null)}
            title={t.rich("transfer.title", { ...richTags, name })}
            description={t.rich("transfer.body", { ...richTags, name })}
            confirmLabel={t("transfer.confirm")}
            pendingLabel={t("transfer.pending")}
            action={() => transferOwnership(tripId, person.userId)}
            onDone={() => {
              toast.success(t.rich("transfer.done", { ...richTags, name }));
              refreshMembership();
            }}
          />
          <ConfirmActionDialog
            open={dialog === "remove"}
            onOpenChange={(open) => setDialog(open ? "remove" : null)}
            destructive
            title={t.rich("removeDialog.title", { ...richTags, name })}
            description={t("removeDialog.body")}
            extra={
              <p className="text-sm text-muted-foreground">
                {t("removeDialog.rejoin")}
              </p>
            }
            confirmLabel={t("removeDialog.confirm")}
            pendingLabel={t("removeDialog.pending")}
            action={() => removeParticipant(tripId, person.userId)}
            onDone={() => {
              toast.success(t.rich("removeDialog.done", { ...richTags, name }));
              refreshMembership();
            }}
          />
        </>
      ) : null}
    </li>
  );
}

/** Whole days since an instant ("created 2 days ago"). */
function daysSince(then: number, now: number) {
  return Math.max(0, Math.floor((now - then) / DAY_MS));
}

/** Days left, counting a started day ("expires in 14 days" for a new link). */
function daysUntil(then: number, now: number) {
  return Math.max(0, Math.ceil((then - now) / DAY_MS));
}

function InviteLinksCard({
  tripId,
  invites,
}: {
  tripId: string;
  invites: InviteLink[];
}) {
  const t = useTranslations("participants.links");
  const queryClient = useQueryClient();
  const [revoking, setRevoking] = useState<string | null>(null);
  // Day counts only: the same on the server and in any time zone.
  const [now] = useState(() => Date.now());

  return (
    <SectionCard
      id="invite-links-title"
      title={t("title")}
      icon={Link2}
      description={t("description")}
    >
      {invites.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y" data-testid="invite-links">
          {invites.map((invite) => {
            const detailsId = `invite-${invite.id}`;
            return (
              <li
                key={invite.id}
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div
                  id={detailsId}
                  className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm"
                >
                  <p className="font-semibold" suppressHydrationWarning>
                    {t("expires", {
                      days: daysUntil(
                        Date.parse(invite.expiresAt),
                        // A link created after this card mounted is newer than `now`.
                        Math.max(now, Date.parse(invite.createdAt)),
                      ),
                    })}
                  </p>
                  <p className="text-muted-foreground" suppressHydrationWarning>
                    {t("created", {
                      days: daysSince(Date.parse(invite.createdAt), now),
                    })}
                    {" · "}
                    {t("joined", { count: invite.useCount })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-describedby={detailsId}
                  onClick={() => setRevoking(invite.id)}
                >
                  {t("revoke")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmActionDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        destructive
        title={t("revokeTitle")}
        description={t("revokeBody")}
        confirmLabel={t("revokeConfirm")}
        pendingLabel={t("revoking")}
        action={() => revokeInvite(tripId, revoking ?? "")}
        onDone={() => {
          toast.success(t("revoked"));
          void queryClient.invalidateQueries({
            queryKey: tripKeys.invites(tripId),
          });
        }}
      />
    </SectionCard>
  );
}

function LeaveTripCard({ tripId }: { tripId: string }) {
  const t = useTranslations("participants.leave");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <SectionCard
      id="leave-trip-title"
      title={t("cardTitle")}
      icon={DoorOpen}
      description={t("cardBody")}
    >
      <Button
        type="button"
        variant="outline"
        className="self-start text-destructive"
        onClick={() => setOpen(true)}
      >
        <DoorOpen aria-hidden className="rtl:-scale-x-100" />
        {t("button")}
      </Button>
      <ConfirmActionDialog
        open={open}
        onOpenChange={setOpen}
        destructive
        title={t("title")}
        description={t("body")}
        confirmLabel={t("confirm")}
        pendingLabel={t("pending")}
        action={async () => {
          // Tell the live-updates listener this exit is intentional.
          markIntentionalExit(tripId);
          return leaveTrip(tripId);
        }}
        onDone={() => {
          toast.success(t("done"));
          router.replace("/");
        }}
      />
    </SectionCard>
  );
}

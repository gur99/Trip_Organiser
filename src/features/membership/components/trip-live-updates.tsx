"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";

import {
  mergeSignal,
  signalChanges,
  type TripSignal,
} from "@/domain/trip-signals";
import { createClient } from "@/lib/supabase/client";

import { consumeIntentionalExit } from "../intentional-exit";
import { fetchTripSignal, tripKeys } from "../participants";
import { personalKeys } from "@/features/personal-equipment/personal-equipment";

/**
 * Keeps an open trip current (D41). Renders nothing.
 *
 * - Listens on the private channel "trip:<id>" (members only) for UPDATE signals on
 *   trip_signals, and on the user's own channel for "membership_ended".
 * - The trip's counters are also a query that refetches on window focus, on
 *   reconnect, whenever the channel (re)subscribes, and every 30 s while visible,
 *   so a missed event is caught up. Realtime only makes updates faster; access is
 *   enforced by RLS.
 * - When a counter moves, only that area is refetched: membership → participants
 *   and links (+ a server refresh for role-dependent parts); details → a server
 *   refresh; tasks → the task list only; equipment → the shared equipment list
 *   only (client data, no server refresh).
 * - When the counters are no longer visible, or a "membership_ended" signal for this
 *   trip arrives, the user has lost access: the trip's cache is dropped and they are
 *   sent to their trips.
 * - Channels are removed when the trip changes, the shell unmounts (sign-out) or
 *   access ends.
 */
export function TripLiveUpdates({
  tripId,
  userId,
  initialSignal,
}: {
  tripId: string;
  userId: string;
  initialSignal: TripSignal;
}) {
  const t = useTranslations("trip");
  const router = useRouter();
  const queryClient = useQueryClient();
  const ended = useRef(false);

  const { data: signal, isSuccess } = useQuery({
    queryKey: tripKeys.signal(tripId),
    queryFn: () => fetchTripSignal(createClient(), tripId),
    initialData: initialSignal,
    // Cheap (one row by key): always check on focus and reconnect, and every
    // 30 s while the tab is visible, as a last safety net for a lost event.
    staleTime: 0,
    refetchInterval: 30_000,
  });

  const accessEnded = useEffectEvent(() => {
    if (ended.current) return;
    ended.current = true;
    queryClient.removeQueries({ queryKey: tripKeys.all(tripId) });
    queryClient.removeQueries({ queryKey: personalKeys.list(tripId) });
    if (!consumeIntentionalExit(tripId)) toast(t("accessEnded"));
    router.replace("/");
  });

  // React to counter changes (from Realtime, focus, reconnect or resubscription).
  const previous = useRef<TripSignal>(initialSignal);
  useEffect(() => {
    if (!isSuccess) return;
    if (signal === null) {
      accessEnded();
      return;
    }
    const changes = signalChanges(previous.current, signal);
    previous.current = signal;
    if (changes.members) {
      void queryClient.invalidateQueries({
        queryKey: tripKeys.participants(tripId),
      });
      void queryClient.invalidateQueries({
        queryKey: tripKeys.invites(tripId),
      });
    }
    if (changes.tasks) {
      void queryClient.invalidateQueries({ queryKey: tripKeys.tasks(tripId) });
    }
    if (changes.equipment) {
      void queryClient.invalidateQueries({
        queryKey: tripKeys.equipment(tripId),
      });
    }
    if (changes.members || changes.details) router.refresh();
  }, [signal, isSuccess, queryClient, router, tripId]);

  const onSignal = useEffectEvent((next: TripSignal) => {
    queryClient.setQueryData<TripSignal | null>(
      tripKeys.signal(tripId),
      (current) => mergeSignal(current, next),
    );
  });
  const recheck = useEffectEvent(() => {
    void queryClient.invalidateQueries({ queryKey: tripKeys.signal(tripId) });
  });

  // Realtime can report a channel as subscribed slightly before database changes
  // flow on it, so each (re)subscription re-reads the counters now and once more
  // shortly after.
  const settleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const recheckAfterSubscribe = useEffectEvent(() => {
    recheck();
    settleTimers.current.push(setTimeout(() => recheck(), 2000));
  });

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const channels: ReturnType<typeof supabase.channel>[] = [];

    void (async () => {
      // Private channels are authorized with the user's current access token.
      await supabase.realtime.setAuth();
      if (cancelled) return;

      channels.push(
        supabase
          .channel(`trip:${tripId}`, { config: { private: true } })
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "trip_signals",
              filter: `trip_id=eq.${tripId}`,
            },
            (payload) => {
              const row = payload.new as {
                details_version: number;
                members_version: number;
                tasks_version: number;
                equipment_version: number;
              };
              onSignal({
                detailsVersion: row.details_version,
                membersVersion: row.members_version,
                tasksVersion: row.tasks_version,
                equipmentVersion: row.equipment_version,
              });
            },
          )
          // Every (re)subscription, and every failure (for example access was
          // lost while offline), re-reads the counters to catch up.
          .subscribe(() => recheckAfterSubscribe()),
        supabase
          .channel(`user:${userId}`, { config: { private: true } })
          .on("broadcast", { event: "membership_ended" }, ({ payload }) => {
            if ((payload as { trip_id?: string }).trip_id === tripId) {
              accessEnded();
            }
          })
          .subscribe(),
      );
    })();

    const timers = settleTimers.current;
    return () => {
      cancelled = true;
      for (const timer of timers.splice(0)) clearTimeout(timer);
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [tripId, userId]);

  return null;
}

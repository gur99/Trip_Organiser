"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { PersonalStatus } from "@/domain/personal-progress";
import { createClient } from "@/lib/supabase/client";

import { updatePersonalItem } from "./actions";
import type { PersonalErrorKey } from "./errors";
import {
  fetchPersonalItems,
  type PersonalItem,
  personalKeys,
} from "./personal-equipment";

const STATUS_MUTATION = ["personal-equipment", "status"] as const;

/** A failed action, carried through TanStack Query's error channel. */
export class PersonalActionError extends Error {
  constructor(readonly errorKey: PersonalErrorKey) {
    super(errorKey);
  }
}

/**
 * The caller's own list (D16). No Realtime (D17): it is refetched whenever the
 * window regains focus (always: staleTime 0), on reconnect and after every change.
 */
export function usePersonalItems(
  tripId: string,
  myUserId: string,
  initialItems: PersonalItem[],
) {
  return useQuery({
    queryKey: personalKeys.list(tripId),
    queryFn: () => fetchPersonalItems(createClient(), tripId, myUserId),
    initialData: initialItems,
    staleTime: 0,
  });
}

/** Replaces one item in the cached list (or removes it with `null`). */
export function useUpdateCachedPersonalItem(tripId: string) {
  const queryClient = useQueryClient();
  return (itemId: string, next: PersonalItem | null) =>
    queryClient.setQueryData<PersonalItem[]>(
      personalKeys.list(tripId),
      (items) =>
        items?.flatMap((item) =>
          item.id === itemId ? (next ? [next] : []) : [item],
        ),
    );
}

/** Adds an item to the cached list (once), then refetches it. */
export function useAddCachedPersonalItem(tripId: string) {
  const queryClient = useQueryClient();
  return (item: PersonalItem) => {
    queryClient.setQueryData<PersonalItem[]>(
      personalKeys.list(tripId),
      (items) =>
        items?.some((existing) => existing.id === item.id)
          ? items
          : [...(items ?? []), item],
    );
    void queryClient.invalidateQueries({
      queryKey: personalKeys.list(tripId),
    });
  };
}

/** Refetches the list (after a template added items). */
export function useRefreshPersonalItems(tripId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: personalKeys.list(tripId) });
}

/**
 * Cycling an item's status is optimistic. On failure the item is put back and the
 * reason shown; while several changes are in flight the list is refetched once,
 * after the last one.
 */
export function useSetPersonalStatus(tripId: string) {
  const t = useTranslations("personalEquipment");
  const queryClient = useQueryClient();
  const key = personalKeys.list(tripId);
  const patchItem = (next: PersonalItem) =>
    queryClient.setQueryData<PersonalItem[]>(key, (items) =>
      items?.map((item) => (item.id === next.id ? next : item)),
    );

  return useMutation({
    mutationKey: [...STATUS_MUTATION, tripId],
    mutationFn: async ({
      item,
      status,
    }: {
      item: PersonalItem;
      status: PersonalStatus;
    }) => {
      const result = await updatePersonalItem(tripId, item.id, { status });
      if (!result.ok) throw new PersonalActionError(result.errorKey);
      return result.item;
    },
    onMutate: async ({ item, status }) => {
      await queryClient.cancelQueries({ queryKey: key });
      patchItem({ ...item, status });
      return { previous: item };
    },
    onError: (error, _variables, context) => {
      if (context) patchItem(context.previous);
      const errorKey =
        error instanceof PersonalActionError ? error.errorKey : "unexpected";
      toast.error(t(`errors.${errorKey}`));
    },
    onSettled: () => {
      if (
        queryClient.isMutating({ mutationKey: [...STATUS_MUTATION, tripId] }) <=
        1
      ) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });
}

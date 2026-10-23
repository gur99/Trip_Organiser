"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { AllocationStatus } from "@/domain/group-progress";
import { tripKeys } from "@/features/membership/participants";

import { setAllocationStatus } from "./actions";
import type { Allocation, GroupItem } from "./equipment";
import type { EquipmentErrorKey } from "./errors";

const STATUS_MUTATION = ["equipment", "status"] as const;

/** A failed action, carried through TanStack Query's error channel. */
export class EquipmentActionError extends Error {
  constructor(readonly errorKey: EquipmentErrorKey) {
    super(errorKey);
  }
}

/** Replaces one item in the trip's cached list (or removes it with `null`). */
export function useUpdateCachedItem(tripId: string) {
  const queryClient = useQueryClient();
  return (itemId: string, next: GroupItem | null) =>
    queryClient.setQueryData<GroupItem[]>(tripKeys.equipment(tripId), (items) =>
      items?.flatMap((item) =>
        item.id === itemId ? (next ? [next] : []) : [item],
      ),
    );
}

/** Adds an item to the cached list (once), then refetches it. */
export function useAddCachedItem(tripId: string) {
  const queryClient = useQueryClient();
  return (item: GroupItem) => {
    queryClient.setQueryData<GroupItem[]>(
      tripKeys.equipment(tripId),
      (items) =>
        items?.some((existing) => existing.id === item.id)
          ? items
          : [...(items ?? []), item],
    );
    void queryClient.invalidateQueries({
      queryKey: tripKeys.equipment(tripId),
    });
  };
}

/** Refetches the list (after quantity changes, which are never optimistic, D18). */
export function useRefreshEquipment(tripId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: tripKeys.equipment(tripId) });
}

/**
 * Changing a share's status is optimistic (PRD §7.2: anyone can change anyone's).
 * It is conditional on the share's version: if its quantity changed meanwhile, the
 * change is refused and the share is put back. While several changes are in flight
 * the list is refetched once, after the last one.
 */
export function useSetAllocationStatus(tripId: string) {
  const t = useTranslations("equipment");
  const queryClient = useQueryClient();
  const key = tripKeys.equipment(tripId);

  const patchShare = (allocation: Allocation) =>
    queryClient.setQueryData<GroupItem[]>(key, (items) =>
      items?.map((item) => ({
        ...item,
        allocations: item.allocations.map((share) =>
          share.id === allocation.id ? allocation : share,
        ),
      })),
    );

  return useMutation({
    mutationKey: [...STATUS_MUTATION, tripId],
    mutationFn: async ({
      allocation,
      status,
    }: {
      allocation: Allocation;
      status: AllocationStatus;
    }) => {
      const result = await setAllocationStatus(
        tripId,
        allocation.id,
        status,
        allocation.version,
      );
      if (!result.ok) throw new EquipmentActionError(result.errorKey);
    },
    onMutate: async ({ allocation, status }) => {
      await queryClient.cancelQueries({ queryKey: key });
      patchShare({ ...allocation, status });
      return { previous: allocation };
    },
    onError: (error, _variables, context) => {
      if (context) patchShare(context.previous);
      const errorKey =
        error instanceof EquipmentActionError ? error.errorKey : "unexpected";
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

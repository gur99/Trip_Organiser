"use server";

import { revalidatePath } from "next/cache";

import { fieldErrors } from "@/features/auth/schemas";
import { endSessionIfRevoked, requireActiveUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { coverFiles, isCoverPrefixOf, TRIP_COVERS_BUCKET } from "./cover";
import {
  deleteTripWithFiles,
  type DeleteTripOutcome,
  supabaseDeletionPorts,
} from "./delete-trip";
import { type TripErrorKey, tripWriteError } from "./errors";
import { readTrip, tripFormValues } from "./queries";
import {
  TRIP_FORM_FIELDS,
  tripDetailsSchema,
  type TripFormValues,
  tripIdSchema,
  type TripValidationKey,
  versionSchema,
} from "./schemas";

export interface TripFormState {
  status: "idle" | "error" | "success" | "conflict";
  /** Echo of the submitted values, so a failed submission keeps the user's input. */
  values?: TripFormValues;
  fieldErrors?: Record<string, TripValidationKey>;
  errorKey?: TripErrorKey;
  tripId?: string;
  /** The version the next edit must be based on. */
  version?: number;
  /** On a conflict: the trip as it is now. */
  latest?: TripFormValues;
}

function readValues(formData: FormData): TripFormValues {
  const values = {} as TripFormValues;
  for (const field of TRIP_FORM_FIELDS) {
    const value = formData.get(field);
    (values as Record<string, string>)[field] =
      typeof value === "string" ? value : "";
  }
  return values;
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

function refreshTrip(tripId: string) {
  revalidatePath("/");
  revalidatePath(`/trips/${tripId}`, "layout");
}

export async function createTrip(
  _previous: TripFormState,
  formData: FormData,
): Promise<TripFormState> {
  await requireActiveUser();
  const values = readValues(formData);
  const parsed = tripDetailsSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      values,
      fieldErrors: fieldErrors<TripValidationKey>(parsed.error),
    };
  }

  const trip = parsed.data;
  const supabase = await createClient();
  const { data: tripId, error } = await supabase.rpc("create_trip", {
    p_name: trip.name,
    p_start_date: trip.startDate,
    p_end_date: trip.endDate,
    p_timezone: trip.timezone,
    p_description: trip.description ?? undefined,
    p_destination_text: trip.destination ?? undefined,
    p_trip_type: trip.tripType ?? undefined,
    p_custom_type_label: trip.customTypeLabel ?? undefined,
  });
  if (error || !tripId) {
    if (error?.code === "42501") await endSessionIfRevoked();
    return { status: "error", values, ...tripWriteError(error ?? {}) };
  }

  revalidatePath("/");
  return { status: "success", values, tripId };
}

/**
 * Owner-only edit of trip details (RLS enforces it). The update is conditional on
 * the version the form was loaded with; if someone saved in between, nothing is
 * overwritten and the user gets the latest values next to their own input.
 */
export async function updateTrip(
  _previous: TripFormState,
  formData: FormData,
): Promise<TripFormState> {
  await requireActiveUser();
  const values = readValues(formData);
  const tripId = tripIdSchema.safeParse(text(formData, "tripId"));
  const version = versionSchema.safeParse(text(formData, "version"));
  if (!tripId.success || !version.success) {
    return { status: "error", values, errorKey: "unexpected" };
  }
  const parsed = tripDetailsSchema.safeParse(values);
  if (!parsed.success) {
    return {
      status: "error",
      values,
      version: version.data,
      fieldErrors: fieldErrors<TripValidationKey>(parsed.error),
    };
  }

  const trip = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trips")
    .update({
      name: trip.name,
      description: trip.description,
      destination_text: trip.destination,
      start_date: trip.startDate,
      end_date: trip.endDate,
      timezone: trip.timezone,
      trip_type: trip.tripType,
      custom_type_label: trip.customTypeLabel,
    })
    .eq("id", tripId.data)
    .eq("version", version.data)
    .select("version");
  if (error) {
    return {
      status: "error",
      values,
      version: version.data,
      ...tripWriteError(error),
    };
  }

  if (!data.length) {
    // Nothing matched: the session ended, the user lost access, they are not the
    // Owner, or the trip changed since the form was loaded. Find out which.
    await endSessionIfRevoked();
    const current = await readTrip(supabase, tripId.data);
    if (!current) return { status: "error", values, errorKey: "notFound" };
    if (current.myRole !== "owner") {
      return { status: "error", values, errorKey: "notOwner" };
    }
    return {
      status: "conflict",
      values,
      version: current.version,
      latest: tripFormValues(current),
    };
  }

  refreshTrip(tripId.data);
  return {
    status: "success",
    values: {
      ...values,
      name: trip.name,
      destination: trip.destination ?? "",
      description: trip.description ?? "",
      customTypeLabel: trip.customTypeLabel ?? "",
    },
    version: data[0].version,
  };
}

export type CoverResult = { ok: true } | { ok: false; errorKey: TripErrorKey };

/**
 * Points the trip at a freshly uploaded cover ("<trip id>/<upload id>") and removes
 * the previous files. Uploading itself happens in the browser with the user's own
 * session; Storage policies allow it only for the Owner.
 */
export async function saveTripCover(
  tripId: string,
  prefix: string,
): Promise<CoverResult> {
  await requireActiveUser();
  if (
    !tripIdSchema.safeParse(tripId).success ||
    !isCoverPrefixOf(prefix, tripId)
  ) {
    return { ok: false, errorKey: "coverFailed" };
  }
  return setCover(tripId, prefix);
}

export async function removeTripCover(tripId: string): Promise<CoverResult> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) {
    return { ok: false, errorKey: "coverFailed" };
  }
  return setCover(tripId, null);
}

async function setCover(
  tripId: string,
  prefix: string | null,
): Promise<CoverResult> {
  const supabase = await createClient();
  const bucket = supabase.storage.from(TRIP_COVERS_BUCKET);
  const previous = (await readTrip(supabase, tripId))?.coverPrefix ?? null;

  const { data, error } = await supabase
    .from("trips")
    .update({ cover_path: prefix })
    .eq("id", tripId)
    .select("id");
  if (error || !data.length) {
    // Don't leave the just-uploaded files behind (best effort).
    if (prefix) await bucket.remove(coverFiles(prefix));
    if (!error) await endSessionIfRevoked();
    const result = error ? tripWriteError(error) : null;
    return {
      ok: false,
      errorKey:
        result && "errorKey" in result && result.errorKey !== "unexpected"
          ? result.errorKey
          : "coverFailed",
    };
  }

  if (previous && previous !== prefix) {
    await bucket.remove(coverFiles(previous));
  }
  refreshTrip(tripId);
  return { ok: true };
}

/**
 * Permanently deletes a trip (Owner only) with the Owner's own session, never the
 * service role. Safe to retry after any failure; see delete-trip.ts.
 */
export async function deleteTrip(
  tripId: string,
  confirmName: string,
): Promise<DeleteTripOutcome> {
  await requireActiveUser();
  if (!tripIdSchema.safeParse(tripId).success) return { status: "notFound" };

  const supabase = await createClient();
  const outcome = await deleteTripWithFiles(
    supabaseDeletionPorts(supabase),
    tripId,
    confirmName,
  );
  if (outcome.status === "failed") await endSessionIfRevoked();
  if (outcome.status === "deleted" || outcome.status === "failed") {
    refreshTrip(tripId);
  }
  return outcome;
}

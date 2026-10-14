import type { TripValidationKey } from "./schemas";

/** Translation keys under `trips.errors`. */
export type TripErrorKey =
  | "unexpected"
  | "notFound"
  | "notOwner"
  | "conflict"
  | "deletionInProgress"
  | "coverFailed"
  | "nameMismatch"
  | "deleteFailed";

/** Database constraint (or trigger) name → the form field it belongs to. */
const CONSTRAINT_FIELDS: Record<
  string,
  { field: string; key: TripValidationKey }
> = {
  trips_name_length: { field: "name", key: "nameTooLong" },
  trips_destination_length: {
    field: "destination",
    key: "destinationTooLong",
  },
  trips_description_length: {
    field: "description",
    key: "descriptionTooLong",
  },
  trips_dates_order: { field: "endDate", key: "endBeforeStart" },
  trips_dates_iso_range: { field: "startDate", key: "dateInvalid" },
  trips_timezone_length: { field: "timezone", key: "timezoneInvalid" },
  trips_timezone_valid: { field: "timezone", key: "timezoneInvalid" },
  trips_custom_type_label: {
    field: "customTypeLabel",
    key: "customTypeLabelRequired",
  },
};

interface DatabaseError {
  code?: string;
  message?: string;
}

/**
 * Maps a Postgres/PostgREST error from a trip write to a form field error, or to a
 * generic message key. Raw database messages are never shown to users.
 */
export function tripWriteError(
  error: DatabaseError,
):
  | { fieldErrors: Record<string, TripValidationKey> }
  | { errorKey: TripErrorKey } {
  if (error.code === "23514" && error.message) {
    for (const [constraint, { field, key }] of Object.entries(
      CONSTRAINT_FIELDS,
    )) {
      if (error.message.includes(constraint)) {
        return { fieldErrors: { [field]: key } };
      }
    }
  }
  if (error.message?.includes("trip_deletion_in_progress")) {
    return { errorKey: "deletionInProgress" };
  }
  return { errorKey: "unexpected" };
}

/** Error codes raised by begin_trip_deletion / delete_trip (see the M2 migration). */
export type DeletionErrorCode =
  | "trip_not_found"
  | "not_owner"
  | "confirmation_mismatch"
  | "deletion_not_started"
  | "files_remaining";

const DELETION_CODES: readonly DeletionErrorCode[] = [
  "trip_not_found",
  "not_owner",
  "confirmation_mismatch",
  "deletion_not_started",
  "files_remaining",
];

export function deletionErrorCode(
  error: DatabaseError | null,
): DeletionErrorCode | null {
  if (!error?.message) return null;
  return DELETION_CODES.find((code) => error.message === code) ?? null;
}

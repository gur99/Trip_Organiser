import { z } from "zod";

import { isIsoDate } from "@/domain/calendar-date";

/**
 * Trip validation shared by the forms (UX) and the server actions (authoritative).
 * The database enforces the same rules again. Messages are translation keys under
 * `trips.validation`. Text limits count code points, as Postgres char_length does.
 */
export const TRIP_TYPES = [
  "camping",
  "hiking",
  "vacation",
  "road_trip",
  "custom",
] as const;
export type TripType = (typeof TRIP_TYPES)[number];

export const TRIP_LIMITS = {
  name: 100,
  description: 2000,
  destination: 200,
  customTypeLabel: 40,
  timezone: 64,
} as const;

/** User text is stored NFC-normalized and trimmed, so typed names compare reliably. */
export const normalizeText = (value: string) => value.normalize("NFC").trim();
const codePoints = (value: string) => [...value].length;

const requiredText = (max: number, requiredKey: string, tooLongKey: string) =>
  z
    .string()
    .transform(normalizeText)
    .refine((value) => value.length > 0, { error: requiredKey })
    .refine((value) => codePoints(value) <= max, { error: tooLongKey });

/** Empty input becomes null (the column is optional). */
const optionalText = (max: number, tooLongKey: string) =>
  z
    .string()
    .transform(normalizeText)
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || codePoints(value) <= max, {
      error: tooLongKey,
    });

const isoDate = (requiredKey: string) =>
  z
    .string()
    .trim()
    .refine((value) => value.length > 0, { error: requiredKey })
    .refine((value) => value.length === 0 || isIsoDate(value), {
      error: "dateInvalid",
    });

/** IANA zone names ("Asia/Jerusalem", "UTC"); the database checks that the zone exists. */
const timezone = z
  .string()
  .trim()
  .refine(
    (value) =>
      value.length <= TRIP_LIMITS.timezone &&
      /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(value),
    { error: "timezoneInvalid" },
  );

export const tripDetailsSchema = z
  .object({
    name: requiredText(TRIP_LIMITS.name, "nameRequired", "nameTooLong"),
    destination: optionalText(TRIP_LIMITS.destination, "destinationTooLong"),
    description: optionalText(TRIP_LIMITS.description, "descriptionTooLong"),
    startDate: isoDate("startDateRequired"),
    endDate: isoDate("endDateRequired"),
    timezone,
    tripType: z
      .enum([...TRIP_TYPES, ""], { error: "tripTypeInvalid" })
      .transform((value) => (value === "" ? null : value)),
    customTypeLabel: z.string().transform(normalizeText),
  })
  .superRefine((value, context) => {
    if (
      isIsoDate(value.startDate) &&
      isIsoDate(value.endDate) &&
      value.endDate < value.startDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "endBeforeStart",
      });
    }
    if (value.tripType === "custom") {
      if (value.customTypeLabel === "") {
        context.addIssue({
          code: "custom",
          path: ["customTypeLabel"],
          message: "customTypeLabelRequired",
        });
      } else if (
        codePoints(value.customTypeLabel) > TRIP_LIMITS.customTypeLabel
      ) {
        context.addIssue({
          code: "custom",
          path: ["customTypeLabel"],
          message: "customTypeLabelTooLong",
        });
      }
    }
  })
  .transform(({ customTypeLabel, ...value }) => ({
    ...value,
    // Only a custom type carries a label.
    customTypeLabel: value.tripType === "custom" ? customTypeLabel : null,
  }));

export type TripDetails = z.output<typeof tripDetailsSchema>;
/** The raw form values, echoed back so a failed submission keeps the user's input. */
export type TripFormValues = z.input<typeof tripDetailsSchema>;

export const TRIP_FORM_FIELDS = [
  "name",
  "destination",
  "description",
  "startDate",
  "endDate",
  "timezone",
  "tripType",
  "customTypeLabel",
] as const satisfies readonly (keyof TripFormValues)[];

export const tripIdSchema = z.uuid();
export const versionSchema = z.coerce.number().int().positive();

export type TripValidationKey =
  | "nameRequired"
  | "nameTooLong"
  | "destinationTooLong"
  | "descriptionTooLong"
  | "startDateRequired"
  | "endDateRequired"
  | "dateInvalid"
  | "endBeforeStart"
  | "timezoneInvalid"
  | "tripTypeInvalid"
  | "customTypeLabelRequired"
  | "customTypeLabelTooLong";

"use client";

import { CalendarRange, MapPin, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import { FormField, TextareaField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  isIsoDate,
  isLongTrip,
  MAX_ISO_DATE,
  MIN_ISO_DATE,
  tripLengthDays,
} from "@/domain/calendar-date";

import {
  createTrip,
  saveTripCover,
  type TripFormState,
  updateTrip,
} from "../actions";
import {
  TRIP_LIMITS,
  type TripFormValues,
  type TripValidationKey,
} from "../schemas";
import { uploadCover } from "../upload-cover";
import { CoverPicker } from "./cover-picker";
import { FormSection } from "./form-section";
import { TimezoneSelect } from "./timezone-select";
import { TripTypeTiles } from "./trip-type-tiles";

const EMPTY_VALUES: TripFormValues = {
  name: "",
  destination: "",
  description: "",
  startDate: "",
  endDate: "",
  timezone: "",
  tripType: "",
  customTypeLabel: "",
};

type EditTrip = { id: string; version: number; values: TripFormValues };

/**
 * Create or edit a trip. Editing is offered to the Owner only (the database
 * enforces it). A version conflict keeps the user's input and offers to save it
 * anyway or to load the latest values instead.
 */
export function TripForm(
  props: { mode: "create" } | { mode: "edit"; trip: EditTrip },
) {
  // "Load the latest" remounts the form with the values from the conflict.
  const [reload, setReload] = useState<{ key: number; trip?: EditTrip }>({
    key: 0,
  });
  if (props.mode === "create") return <TripFormInner mode="create" />;
  return (
    <TripFormInner
      key={reload.key}
      mode="edit"
      trip={reload.trip ?? props.trip}
      onLoadLatest={(trip) => setReload(({ key }) => ({ key: key + 1, trip }))}
    />
  );
}

function TripFormInner({
  mode,
  trip,
  onLoadLatest,
}: {
  mode: "create" | "edit";
  trip?: EditTrip;
  onLoadLatest?: (trip: EditTrip) => void;
}) {
  const t = useTranslations("trips");
  const router = useRouter();
  const [coverFile, setCoverFile] = useState<File | null>(null);

  const [state, formAction, isPending] = useActionState(
    async (previous: TripFormState, formData: FormData) => {
      if (mode === "edit") {
        const result = await updateTrip(previous, formData);
        if (result.status === "success") toast.success(t("form.saved"));
        return result;
      }
      const result = await createTrip(previous, formData);
      if (result.status === "success" && result.tripId) {
        if (coverFile) {
          try {
            const prefix = await uploadCover(result.tripId, coverFile);
            const saved = await saveTripCover(result.tripId, prefix);
            if (!saved.ok) throw new Error(saved.errorKey);
          } catch {
            toast.error(t("errors.createdWithoutCover"));
          }
        }
        router.push(`/trips/${result.tripId}`);
      }
      return result;
    },
    {
      status: "idle",
      values: trip?.values ?? EMPTY_VALUES,
      version: trip?.version,
    } satisfies TripFormState,
  );

  const values = state.values ?? EMPTY_VALUES;
  // Controlled fields (they drive live hints); re-synced whenever a result arrives.
  const [synced, setSynced] = useState(state);
  const [live, setLive] = useState(() => ({
    startDate: values.startDate,
    endDate: values.endDate,
    timezone: values.timezone,
    tripType: values.tripType,
  }));
  if (synced !== state) {
    setSynced(state);
    setLive({
      startDate: values.startDate,
      endDate: values.endDate,
      timezone: values.timezone,
      tripType: values.tripType,
    });
  }

  const fieldError = (field: string) => {
    const key = state.fieldErrors?.[field] as TripValidationKey | undefined;
    return key ? t(`validation.${key}`) : undefined;
  };
  const longTrip =
    isIsoDate(live.startDate) &&
    isIsoDate(live.endDate) &&
    live.endDate >= live.startDate &&
    isLongTrip(live.startDate, live.endDate);
  const isSuccess = state.status === "success";

  const sectionLevel = mode === "create" ? 2 : 3;
  const sectionVariant = mode === "create" ? "card" : "plain";
  const lengthDays =
    isIsoDate(live.startDate) &&
    isIsoDate(live.endDate) &&
    live.endDate >= live.startDate
      ? tripLengthDays(live.startDate, live.endDate)
      : null;

  return (
    <form
      action={formAction}
      className={cn("flex flex-col", mode === "create" ? "gap-6" : "gap-5")}
      noValidate
    >
      {trip ? (
        <>
          <input type="hidden" name="tripId" value={trip.id} />
          <input
            type="hidden"
            name="version"
            value={state.version ?? trip.version}
          />
        </>
      ) : null}

      <FormSection
        id={`${mode}-basics`}
        number={1}
        title={t("form.sectionBasics")}
        headingLevel={sectionLevel}
        variant={sectionVariant}
      >
        <FormField
          label={t("form.nameLabel")}
          name="name"
          required
          dir="auto"
          autoComplete="off"
          maxLength={TRIP_LIMITS.name * 2}
          defaultValue={values.name}
          error={fieldError("name")}
        />
        <FormField
          label={t("form.destinationLabel")}
          name="destination"
          icon={MapPin}
          dir="auto"
          autoComplete="off"
          maxLength={TRIP_LIMITS.destination * 2}
          defaultValue={values.destination}
          hint={t("form.destinationHint")}
          error={fieldError("destination")}
        />
      </FormSection>

      <FormSection
        id={`${mode}-dates`}
        number={2}
        title={t("form.datesLegend")}
        headingLevel={sectionLevel}
        variant={sectionVariant}
        aside={
          // The live length, e.g. "3 days" (both ends count).
          <span
            role="status"
            aria-live="polite"
            data-testid="trip-length-chip"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full bg-primary-tint px-3 text-sm font-semibold text-primary-strong tabular-nums",
              lengthDays === null && "hidden",
            )}
          >
            <CalendarRange aria-hidden className="size-4" />
            {lengthDays === null ? null : t("length", { days: lengthDays })}
          </span>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("form.startDateLabel")}
            name="startDate"
            type="date"
            // Dates read left to right in both languages (like numbers, emails and
            // passwords); the value is always ISO (YYYY-MM-DD) whatever the UI language.
            dir="ltr"
            required
            min={MIN_ISO_DATE}
            max={MAX_ISO_DATE}
            value={live.startDate}
            onChange={(event) =>
              setLive((current) => ({
                ...current,
                startDate: event.target.value,
              }))
            }
            error={fieldError("startDate")}
          />
          <FormField
            label={t("form.endDateLabel")}
            name="endDate"
            type="date"
            // Dates read left to right in both languages (like numbers, emails and
            // passwords); the value is always ISO (YYYY-MM-DD) whatever the UI language.
            dir="ltr"
            required
            min={isIsoDate(live.startDate) ? live.startDate : MIN_ISO_DATE}
            max={MAX_ISO_DATE}
            value={live.endDate}
            onChange={(event) =>
              setLive((current) => ({
                ...current,
                endDate: event.target.value,
              }))
            }
            error={fieldError("endDate")}
          />
        </div>
        {/* Soft warning only (D14): long trips are allowed. */}
        <div role="status" aria-live="polite">
          {longTrip ? (
            <p
              data-testid="long-trip-warning"
              className="flex items-start gap-2 rounded-xl border border-warning/25 bg-warning-tint px-3 py-2.5 text-sm text-warning"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("form.longTripWarning", {
                days: tripLengthDays(live.startDate, live.endDate),
              })}
            </p>
          ) : null}
        </div>
        <TimezoneSelect
          value={live.timezone}
          onChange={(timezone) =>
            setLive((current) => ({ ...current, timezone }))
          }
          error={fieldError("timezone")}
        />
      </FormSection>

      <FormSection
        id={`${mode}-details`}
        number={3}
        title={t("form.sectionDetails")}
        headingLevel={sectionLevel}
        variant={sectionVariant}
      >
        <TripTypeTiles
          value={live.tripType}
          onChange={(tripType) =>
            setLive((current) => ({ ...current, tripType }))
          }
          error={fieldError("tripType")}
        />
        {live.tripType === "custom" ? (
          <FormField
            label={t("form.customTypeLabel")}
            name="customTypeLabel"
            required
            dir="auto"
            autoComplete="off"
            maxLength={TRIP_LIMITS.customTypeLabel * 2}
            defaultValue={values.customTypeLabel}
            error={fieldError("customTypeLabel")}
          />
        ) : null}
        <TextareaField
          label={t("form.descriptionLabel")}
          name="description"
          dir="auto"
          maxLength={TRIP_LIMITS.description * 2}
          defaultValue={values.description}
          error={fieldError("description")}
        />
      </FormSection>

      {mode === "create" ? (
        <FormSection
          id="create-cover"
          number={4}
          title={t("form.sectionCover")}
          headingLevel={sectionLevel}
          variant={sectionVariant}
        >
          <CoverPicker
            file={coverFile}
            onChange={setCoverFile}
            disabled={isPending}
          />
        </FormSection>
      ) : null}

      {state.status === "conflict" && state.latest && trip ? (
        <div
          role="alert"
          data-slot="form-alert"
          className="flex flex-col gap-3 rounded-xl border border-warning/25 bg-warning-tint p-4 text-sm text-warning"
        >
          <div className="flex items-start gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{t("conflict.title")}</p>
              <p>{t("conflict.body")}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isPending}>
              {t("conflict.keepMine")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() =>
                onLoadLatest?.({
                  id: trip.id,
                  version: state.version ?? trip.version,
                  values: state.latest!,
                })
              }
            >
              {t("conflict.loadLatest")}
            </Button>
          </div>
        </div>
      ) : null}

      {state.errorKey ? (
        <FormAlert variant="error">{t(`errors.${state.errorKey}`)}</FormAlert>
      ) : null}

      {state.status !== "conflict" ? (
        // Phones: a sticky action bar above the tab bar (safe-area aware), so the
        // main action is always in reach; from md it sits at the end of the form.
        <div
          data-testid="form-actions"
          className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-10 -mx-4 border-t bg-card/95 px-4 py-3 backdrop-blur-md md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
        >
          <Button
            type="submit"
            className="w-full md:w-auto md:px-6"
            disabled={isPending || (mode === "create" && isSuccess)}
          >
            {mode === "create"
              ? isPending || isSuccess
                ? t("form.creating")
                : t("form.create")
              : isPending
                ? t("form.saving")
                : t("form.save")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

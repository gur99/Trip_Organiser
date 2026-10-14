"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/forms/form-alert";
import {
  FormField,
  SelectField,
  TextareaField,
} from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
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
  TRIP_TYPES,
  type TripFormValues,
  type TripValidationKey,
} from "../schemas";
import { uploadCover } from "../upload-cover";
import { CoverPicker } from "./cover-picker";
import { TimezoneSelect } from "./timezone-select";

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

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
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
        dir="auto"
        autoComplete="off"
        maxLength={TRIP_LIMITS.destination * 2}
        defaultValue={values.destination}
        hint={t("form.destinationHint")}
        error={fieldError("destination")}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">
          {t("form.datesLegend")}
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t("form.startDateLabel")}
            name="startDate"
            type="date"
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
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            >
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("form.longTripWarning", {
                days: tripLengthDays(live.startDate, live.endDate),
              })}
            </p>
          ) : null}
        </div>
      </fieldset>

      <TimezoneSelect
        value={live.timezone}
        onChange={(timezone) =>
          setLive((current) => ({ ...current, timezone }))
        }
        error={fieldError("timezone")}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("form.typeLabel")}
          name="tripType"
          value={live.tripType}
          onChange={(event) =>
            setLive((current) => ({
              ...current,
              tripType: event.target.value as TripFormValues["tripType"],
            }))
          }
          error={fieldError("tripType")}
        >
          <option value="">{t("form.typeNone")}</option>
          {TRIP_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </SelectField>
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
      </div>

      <TextareaField
        label={t("form.descriptionLabel")}
        name="description"
        dir="auto"
        maxLength={TRIP_LIMITS.description * 2}
        defaultValue={values.description}
        error={fieldError("description")}
      />

      {mode === "create" ? (
        <CoverPicker
          file={coverFile}
          onChange={setCoverFile}
          disabled={isPending}
        />
      ) : null}

      {state.status === "conflict" && state.latest && trip ? (
        <div
          role="alert"
          data-slot="form-alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          <div className="flex flex-col gap-1">
            <p className="font-medium">{t("conflict.title")}</p>
            <p>{t("conflict.body")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11" disabled={isPending}>
              {t("conflict.keepMine")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11"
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
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            className="h-11 w-full sm:w-auto sm:px-6"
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

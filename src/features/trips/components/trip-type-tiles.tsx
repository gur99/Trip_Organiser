"use client";

import { CircleAlert, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { TRIP_TYPES, type TripFormValues } from "../schemas";
import { TYPE_ICONS } from "./trip-cover";

type TypeValue = TripFormValues["tripType"];

const OPTIONS: readonly TypeValue[] = ["", ...TRIP_TYPES];

/**
 * Trip type as selection tiles (design-guidelines §8.4). It is a real radio group:
 * one native radio per tile (an invisible input covering the tile), a fieldset
 * and a legend, so arrow keys, Space and screen readers work as usual. Field name
 * and values are the same as the former select ("" = not specified).
 */
export function TripTypeTiles({
  value,
  onChange,
  error,
}: {
  value: TypeValue;
  onChange: (value: TypeValue) => void;
  error?: string;
}) {
  const t = useTranslations("trips");
  const errorId = useId();

  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? errorId : undefined}
      data-testid="trip-type-tiles"
    >
      <legend className="mb-1.5 text-sm font-semibold">
        {t("form.typeLabel")}
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {OPTIONS.map((option) => {
          const Icon = TYPE_ICONS[option === "" ? "none" : option];
          const label =
            option === "" ? t("form.typeNone") : t(`types.${option}`);
          return (
            <label
              key={option || "none"}
              className="group relative flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-input bg-card px-2 py-3 text-center text-sm font-medium transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-primary-tint has-checked:text-primary-strong has-checked:shadow-[inset_0_0_0_1px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="tripType"
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="absolute inset-0 size-full cursor-pointer appearance-none rounded-xl opacity-0"
              />
              <Icon aria-hidden className="size-6" strokeWidth={1.75} />
              <span>{label}</span>
              <span
                aria-hidden
                className="absolute end-2 top-2 hidden size-5 items-center justify-center rounded-full bg-primary text-primary-foreground group-has-checked:flex"
              >
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p
          id={errorId}
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}

"use client";

import { Minus, Plus } from "lucide-react";
import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * − value + with 44 px buttons and a numeric input in between (keyboard: type a
 * number, or Arrow Up/Down). Values are clamped to [min, max]; the buttons say what
 * they change ("Increase Dana's share of Tent"). Numbers use tabular digits and the
 * group reads in the page direction (minus at the start).
 */
export function QuantityStepper({
  value,
  min = 0,
  max,
  onChange,
  label,
  decreaseLabel,
  increaseLabel,
  disabled = false,
  className,
  id: inputId,
  "aria-describedby": describedBy,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** The input's accessible name. */
  label: string;
  decreaseLabel: string;
  increaseLabel: string;
  disabled?: boolean;
  className?: string;
  /** From a field wrapper, so its visible label and hint describe the input. */
  id?: string;
  "aria-describedby"?: string;
}) {
  const generated = useId();
  const id = inputId ?? generated;
  const clamp = (next: number) =>
    Math.min(
      Math.max(Number.isFinite(next) ? Math.trunc(next) : min, min),
      max,
    );
  const button =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-input bg-card text-foreground focus-ring transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4";
  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      className={cn("inline-flex items-center gap-1", className)}
    >
      <span id={`${id}-label`} className="sr-only">
        {label}
      </span>
      <button
        type="button"
        className={button}
        aria-label={decreaseLabel}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
      >
        <Minus aria-hidden />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-describedby={describedBy}
        onChange={(event) => onChange(clamp(event.target.valueAsNumber))}
        onFocus={(event) => event.target.select()}
        className="h-11 w-14 [appearance:textfield] rounded-lg border border-input bg-card text-center text-base font-semibold tabular-nums focus-ring disabled:opacity-40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        className={button}
        aria-label={increaseLabel}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <Plus aria-hidden />
      </button>
    </div>
  );
}

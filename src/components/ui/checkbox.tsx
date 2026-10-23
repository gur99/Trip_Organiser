"use client";

import * as React from "react";
import { cn } from "cn";
import { Check, Minus } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";

/**
 * A round checkbox for marking things done (tasks; later packing). The visible
 * circle is 24 px (a dash when only some are checked), but the control itself is a 44 px touch target. Its accessible
 * name must say what it checks (aria-label), not just "done". The border uses the
 * input outline (3:1, WCAG 1.4.11); checked is solid teal with a white tick.
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/checkbox flex size-11 shrink-0 items-center justify-center rounded-full focus-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="flex size-6 items-center justify-center rounded-full border-2 border-input bg-card transition-colors group-hover/checkbox:border-primary group-data-[state=checked]/checkbox:border-primary group-data-[state=checked]/checkbox:bg-primary group-data-[state=indeterminate]/checkbox:border-primary group-data-[state=indeterminate]/checkbox:bg-primary"
      >
        <CheckboxPrimitive.Indicator className="text-primary-foreground">
          {props.checked === "indeterminate" ? (
            <Minus className="size-4" strokeWidth={3} />
          ) : (
            <Check className="size-4" strokeWidth={3} />
          )}
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

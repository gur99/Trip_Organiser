import * as React from "react";
import { cn } from "cn";

/**
 * Shared look of text-like controls: white, a 3:1 outline (WCAG 1.4.11), 12 px
 * radius, 44 px tall, 16 px text (so iOS does not zoom in).
 */
export const controlClasses =
  "w-full min-w-0 rounded-lg border border-input bg-card text-base text-foreground transition-colors placeholder:text-muted-foreground focus-ring focus-visible:border-ring disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        controlClasses,
        "h-11 px-3 py-2 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

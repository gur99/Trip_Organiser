"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * App-wide toasts (success and error notifications). Sonner announces them in a
 * polite live region. Mounted once in the root layout, so a toast survives client
 * navigation (for example "Trip deleted" after returning to the dashboard).
 * On phones it sits above the bottom tab bar.
 */
export function Toaster({
  closeLabel,
  ...props
}: ToasterProps & { closeLabel: string }) {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      offset={24}
      mobileOffset={{ bottom: 80 }}
      closeButton
      toastOptions={{
        closeButtonAriaLabel: closeLabel,
        classNames: {
          toast: "font-sans text-sm shadow-raised",
          // WCAG 2.2 target size: Sonner's own close button is 20 × 20 px.
          closeButton: "!size-6",
          success: "[&_[data-icon]]:text-success",
          error: "[&_[data-icon]]:text-destructive",
        },
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "calc(var(--radius) * 1.4)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

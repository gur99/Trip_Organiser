"use client";

import { CircleAlert, LoaderCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { EQUIPMENT_LIMITS } from "@/features/group-equipment/schemas";

import { createPersonalItem } from "../actions";
import { useAddCachedPersonalItem } from "../use-personal-mutations";

/**
 * Quick add to the caller's own checklist: a name and how many (default 1), then
 * Enter. Focus stays in the name field for the next item and the input is kept if
 * saving fails. The category is chosen later in the item sheet.
 */
export function PersonalQuickAdd({ tripId }: { tripId: string }) {
  const t = useTranslations("personalEquipment");
  const tEquipment = useTranslations("equipment");
  const addCached = useAddCachedPersonalItem(tripId);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (name.trim() === "") {
      setError(tEquipment("validation.nameRequired"));
      input.current?.focus();
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const result = await createPersonalItem(tripId, { name, quantity });
      if (result.ok) {
        addCached(result.item);
        setName("");
        setQuantity(1);
        toast.success(t("toast.added"));
      } else {
        const fieldKey =
          result.fieldErrors?.name ?? result.fieldErrors?.quantity;
        setError(
          fieldKey
            ? tEquipment(`validation.${fieldKey}`)
            : t(`errors.${result.errorKey}`),
        );
      }
    } catch {
      setError(t("errors.unexpected"));
    } finally {
      setPending(false);
      input.current?.focus();
    }
  }

  const errorId = `${id}-error`;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <label htmlFor={id} className="sr-only">
        {t("quickAdd.label")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          ref={input}
          id={id}
          dir="auto"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("quickAdd.placeholder")}
          maxLength={EQUIPMENT_LIMITS.name * 2}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-w-0 basis-full sm:flex-1 sm:basis-0"
        />
        <QuantityStepper
          value={quantity}
          min={1}
          max={EQUIPMENT_LIMITS.quantity}
          onChange={setQuantity}
          label={t("quickAdd.quantity")}
          decreaseLabel={t("quickAdd.decrease")}
          increaseLabel={t("quickAdd.increase")}
        />
        <Button
          type="submit"
          disabled={pending}
          className="flex-1 sm:flex-none"
        >
          {pending ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Plus aria-hidden />
          )}
          {pending ? t("quickAdd.adding") : t("quickAdd.submit")}
        </Button>
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-sm text-destructive"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </form>
  );
}

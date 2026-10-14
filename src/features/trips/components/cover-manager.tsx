"use client";

import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { removeTripCover, saveTripCover } from "../actions";
import type { TripType } from "../schemas";
import { ACCEPTED_COVER_TYPES } from "../cover";
import { coverFileProblem, uploadCover } from "../upload-cover";
import { TripCover } from "./trip-cover";

/** Owner-only: upload, replace or remove the trip's cover photo. */
export function CoverManager({
  tripId,
  tripName,
  tripType,
  coverUrl,
  disabled,
}: {
  tripId: string;
  tripName: string;
  tripType: TripType | null;
  coverUrl: string | null;
  /** True while a started deletion is unfinished: the database refuses new files. */
  disabled: boolean;
}) {
  const t = useTranslations("trips");
  const tTrip = useTranslations("trip");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, startRemoving] = useTransition();
  const busy = isUploading || isRemoving;

  async function upload(file: File) {
    const problem = coverFileProblem(file);
    if (problem) {
      toast.error(t(`errors.${problem}`));
      return;
    }
    setIsUploading(true);
    try {
      const prefix = await uploadCover(tripId, file);
      const result = await saveTripCover(tripId, prefix);
      if (!result.ok) {
        toast.error(t(`errors.${result.errorKey}`));
        return;
      }
      router.refresh();
    } catch {
      toast.error(t("errors.coverFailed"));
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Private signed URL (see TripCover); without one, the type's fallback. */}
      <div className="aspect-[2/1] w-full overflow-hidden rounded-2xl sm:aspect-[3/1]">
        <TripCover
          tripType={tripType}
          coverUrl={coverUrl ?? undefined}
          sizes="(min-width: 768px) 42rem, 100vw"
          alt={coverUrl ? tTrip("coverAlt", { name: tripName }) : ""}
        />
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_COVER_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="cover-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus aria-hidden />
          {isUploading
            ? t("form.coverUploading")
            : coverUrl
              ? t("form.coverChange")
              : t("form.coverChoose")}
        </Button>
        {coverUrl ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              startRemoving(async () => {
                const result = await removeTripCover(tripId);
                if (!result.ok) toast.error(t(`errors.${result.errorKey}`));
                router.refresh();
              })
            }
          >
            {t("form.coverRemove")}
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        {disabled ? t("errors.deletionInProgress") : t("form.coverHint")}
      </p>
    </div>
  );
}

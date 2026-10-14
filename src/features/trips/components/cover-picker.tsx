"use client";

import { ImagePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { ACCEPTED_COVER_TYPES } from "../cover";
import { type CoverFileProblem, coverFileProblem } from "../upload-cover";

/**
 * Picks a cover photo while creating a trip and shows a preview. Nothing is uploaded
 * here: the file is uploaded after the trip exists, because only the trip's Owner
 * may write to its folder. The file input has no `name`, so the photo is never sent
 * to the server action itself.
 */
export function CoverPicker({
  file,
  onChange,
  disabled,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("trips");
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const [problem, setProblem] = useState<CoverFileProblem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setPreviewUrl(url));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [file]);

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="text-sm font-medium">
        {t("form.coverLabel")}
      </span>
      {file && previewUrl ? (
        // A local preview of the chosen file (blob: URL). Photos are never mirrored.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt={t("form.coverPreviewAlt")}
          className="aspect-[3/1] w-full rounded-xl bg-muted object-cover"
        />
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_COVER_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="cover-input"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          event.target.value = "";
          if (!picked) return;
          const found = coverFileProblem(picked);
          setProblem(found);
          onChange(found ? null : picked);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus aria-hidden />
          {file ? t("form.coverChange") : t("form.coverChoose")}
        </Button>
        {file ? (
          <Button
            type="button"
            variant="ghost"
            className="h-11"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            {t("form.coverClear")}
          </Button>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {t(`errors.${problem}`)}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("form.coverHint")}</p>
      )}
    </div>
  );
}

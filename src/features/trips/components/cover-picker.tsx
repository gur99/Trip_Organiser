"use client";

import { ImagePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { ACCEPTED_COVER_TYPES } from "../cover";
import { type CoverFileProblem, coverFileProblem } from "../upload-cover";

/**
 * Picks a cover photo while creating a trip (a drop zone: click, keyboard or drag
 * and drop) and shows a preview. Nothing is uploaded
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
  const [isDragging, setIsDragging] = useState(false);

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

  function pick(picked: File | null) {
    if (!picked) return;
    const found = coverFileProblem(picked);
    setProblem(found);
    onChange(found ? null : picked);
  }

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="sr-only">
        {t("form.coverLabel")}
      </span>
      {file && previewUrl ? (
        // A local preview of the chosen file (blob: URL), in the hero's proportions.
        // Photos are never mirrored.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt={t("form.coverPreviewAlt")}
          className="aspect-[2/1] w-full rounded-2xl bg-muted object-cover shadow-soft"
        />
      ) : (
        // A large drop zone: click (or Enter/Space) to choose, or drop a file on it.
        <button
          type="button"
          disabled={disabled}
          data-dragging={isDragging || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            pick(event.dataTransfer.files?.[0] ?? null);
          }}
          className="flex aspect-[2/1] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-input bg-muted/60 px-4 text-center focus-ring transition-colors hover:border-primary hover:bg-primary-tint disabled:opacity-60 data-dragging:border-primary data-dragging:bg-primary-tint"
        >
          <span
            aria-hidden
            className="flex size-12 items-center justify-center rounded-full bg-card text-primary-strong shadow-soft"
          >
            <ImagePlus className="size-6" />
          </span>
          <span className="font-semibold text-primary-strong">
            {t("form.coverChoose")}
          </span>
          <span className="text-sm text-muted-foreground">
            {t("form.coverDrop")}
          </span>
        </button>
      )}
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
          pick(picked);
        }}
      />
      {file ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus aria-hidden />
            {t("form.coverChange")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            {t("form.coverClear")}
          </Button>
        </div>
      ) : null}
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

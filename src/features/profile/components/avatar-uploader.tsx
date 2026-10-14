"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

import { removeAvatar, saveAvatar } from "../actions";
import {
  ACCEPTED_IMAGE_TYPES,
  AVATAR_BUCKET,
  AVATAR_SIZE,
  MAX_SOURCE_IMAGE_BYTES,
  newAvatarPath,
} from "../avatar";
import { toSquareWebp } from "../resize-image";
import { UserAvatar } from "./user-avatar";

type ErrorKey = "photoTooLarge" | "photoType" | "photoFailed";

export function AvatarUploader({
  userId,
  displayName,
  avatarUrl,
}: {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}) {
  const t = useTranslations("settings");
  const tErrors = useTranslations("profile.errors");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [errorKey, setErrorKey] = useState<ErrorKey | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, startRemoving] = useTransition();

  async function upload(file: File) {
    setErrorKey(null);
    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
      setErrorKey("photoType");
      return;
    }
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      setErrorKey("photoTooLarge");
      return;
    }

    setIsUploading(true);
    try {
      const image = await toSquareWebp(file, AVATAR_SIZE);
      const path = newAvatarPath(userId);
      const { error } = await createClient()
        .storage.from(AVATAR_BUCKET)
        .upload(path, image, { contentType: "image/webp" });
      if (error) throw error;
      const result = await saveAvatar(path);
      if (!result.ok) throw new Error("save failed");
      router.refresh();
    } catch {
      setErrorKey("photoFailed");
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-start gap-3">
        <UserAvatar
          name={displayName}
          url={avatarUrl}
          alt={avatarUrl ? t("photoAlt", { name: displayName }) : undefined}
          className="size-20 text-2xl font-semibold ring-4 ring-primary-tint"
        />
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            data-testid="avatar-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={isUploading || isRemoving}
            onClick={() => inputRef.current?.click()}
          >
            {isUploading
              ? t("photoUploading")
              : avatarUrl
                ? t("photoChange")
                : t("photoUpload")}
          </Button>
          {avatarUrl ? (
            <Button
              type="button"
              variant="ghost"
              disabled={isUploading || isRemoving}
              onClick={() =>
                startRemoving(async () => {
                  const result = await removeAvatar();
                  if (!result.ok) setErrorKey("photoFailed");
                  router.refresh();
                })
              }
            >
              {t("photoRemove")}
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t("photoHint")}</p>
      {errorKey ? (
        <FormAlert variant="error">{tErrors(errorKey)}</FormAlert>
      ) : null}
    </div>
  );
}

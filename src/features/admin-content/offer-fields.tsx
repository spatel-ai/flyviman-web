"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { messageFor } from "@/lib/api/messages";
import type { Schemas } from "@/lib/api/types";
import { useMe } from "@/lib/api/use-me";
import { uploadFile } from "@/lib/uploads";
import { isInternal } from "@/lib/internal-path";
import { fromLocalParts, toLocalParts } from "./offer-schedule";

type Item = Schemas["ContentItemResponseDto"];

const IMAGE_TYPES = ["image/jpeg", "image/png"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** The offer-only fields of the content form: picture, button, code, window. */
export function useOfferFields(item?: Item) {
  const start = toLocalParts(item?.startsAt);
  const end = toLocalParts(item?.endsAt);
  const [ctaLabel, setCtaLabel] = useState(item?.ctaLabel ?? "");
  const [ctaPath, setCtaPath] = useState(item?.ctaPath ?? "");
  const [promoCode, setPromoCode] = useState(item?.promoCode ?? "");
  // Only a super administrator links a promotion; the API refuses the field
  // from anyone else, so it is neither shown nor sent.
  const canLinkPromo = useMe().data?.role === "SUPER_ADMIN";
  const [startDate, setStartDate] = useState(start.date);
  const [startTime, setStartTime] = useState(start.time);
  const [endDate, setEndDate] = useState(end.date);
  const [endTime, setEndTime] = useState(end.time);
  const [imageFileId, setImageFileId] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const hasImage = Boolean(imageFileId ?? item?.imageFileId);

  async function choose(file: File | null) {
    setImageError(null);
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setImageError("Choose a JPEG or PNG picture.");
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      setImageError("Choose a picture of up to 10 MB.");
      return;
    }
    setUploading(true);
    try {
      setImageFileId(await uploadFile("MARKETING_IMAGE", file));
      setLocalPreview(URL.createObjectURL(file));
    } catch (failure) {
      setImageError(messageFor(failure));
    } finally {
      setUploading(false);
    }
  }

  /** What is wrong with the offer fields, or `null`. */
  function problem(published: boolean): string | null {
    if (ctaPath.trim() && !isInternal(ctaPath.trim())) {
      return "The button path must be a page on this site, such as /search.";
    }
    const startsAt = fromLocalParts(startDate, startTime);
    const endsAt = fromLocalParts(endDate, endTime);
    if (startsAt && endsAt && endsAt <= startsAt) {
      return "The end must be after the start.";
    }
    if (published && (!hasImage || !ctaLabel.trim() || !ctaPath.trim())) {
      return "A published offer needs a picture, a button label and a button path.";
    }
    return null;
  }

  /** Fields to send; `null` clears one on an update. */
  function payload() {
    return {
      ...(imageFileId ? { imageFileId } : {}),
      ctaLabel: ctaLabel.trim() || null,
      ctaPath: ctaPath.trim() || null,
      ...(canLinkPromo ? { promoCode: promoCode.trim() || null } : {}),
      startsAt: fromLocalParts(startDate, startTime),
      endsAt: fromLocalParts(endDate, endTime),
    };
  }

  const element = (
    <>
      <Input
        label="Picture"
        type="file"
        accept={IMAGE_TYPES.join(",")}
        hint={
          uploading
            ? "Uploading…"
            : hasImage
              ? "A picture is attached. Choose another file to replace it."
              : "JPEG or PNG, up to 10 MB. Landscape works best."
        }
        error={imageError ?? undefined}
        disabled={uploading}
        onChange={(event) => void choose(event.target.files?.[0] ?? null)}
        className="w-full min-w-0 py-1.5 text-body-sm file:mr-3 file:rounded-pill file:border-0 file:bg-border/60 file:px-3 file:py-1 file:text-body-sm file:text-foreground"
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Button label"
          value={ctaLabel}
          maxLength={40}
          onChange={(event) => setCtaLabel(event.target.value)}
        />
        <Input
          label="Button path"
          hint="For example /search"
          value={ctaPath}
          maxLength={200}
          onChange={(event) => setCtaPath(event.target.value)}
        />
      </div>
      {canLinkPromo ? (
        <Input
          label="Promotion code"
          hint="Optional. A code running now; the offer hides when it ends."
          value={promoCode}
          maxLength={40}
          onChange={(event) => setPromoCode(event.target.value)}
        />
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Shows from"
          type="date"
          value={startDate}
          onChange={(event) => setStartDate(event.target.value)}
        />
        <Input
          label="From time"
          type="time"
          value={startTime}
          onChange={(event) => setStartTime(event.target.value)}
        />
        <Input
          label="Shows until"
          type="date"
          value={endDate}
          onChange={(event) => setEndDate(event.target.value)}
        />
        <Input
          label="Until time"
          type="time"
          value={endTime}
          onChange={(event) => setEndTime(event.target.value)}
        />
      </div>
    </>
  );

  return { element, problem, payload, localPreview, ctaLabel, uploading };
}

"use client";

import { useState } from "react";
import {
  OFFER_ARTWORKS,
  OfferArt,
  isOfferArtwork,
  type OfferArtwork,
} from "@/components/shared/offer-art/offer-art";
import { Button } from "@/components/ui/button";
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

/**
 * The offer-only fields of the content form: illustration or picture,
 * button, code, window.
 */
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
  const savedArtwork = isOfferArtwork(item?.artwork) ? item.artwork : null;
  const [artwork, setArtwork] = useState<OfferArtwork | null>(savedArtwork);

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
    if (
      published &&
      ((!hasImage && !artwork) || !ctaLabel.trim() || !ctaPath.trim())
    ) {
      return "A published offer needs an illustration or a picture, a button label and a button path.";
    }
    return null;
  }

  /** Fields to send; `null` clears one on an update. */
  function payload() {
    return {
      ...(imageFileId ? { imageFileId } : {}),
      // Sent only when it changes, so an offer without one sends nothing.
      ...(artwork !== savedArtwork ? { artwork } : {}),
      ctaLabel: ctaLabel.trim() || null,
      ctaPath: ctaPath.trim() || null,
      ...(canLinkPromo ? { promoCode: promoCode.trim() || null } : {}),
      startsAt: fromLocalParts(startDate, startTime),
      endsAt: fromLocalParts(endDate, endTime),
    };
  }

  const element = (
    <>
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-body-sm font-medium text-foreground">
          Illustration
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OFFER_ARTWORKS.map((option) => (
            <label key={option.key} className="group flex flex-col gap-1">
              <input
                type="radio"
                name="offer-artwork"
                value={option.key}
                checked={artwork === option.key}
                onChange={() => setArtwork(option.key)}
                className="peer sr-only"
              />
              <span className="overflow-hidden rounded-sm border border-border ring-accent ring-offset-2 ring-offset-surface-raised peer-checked:border-accent peer-checked:ring-2 peer-focus-visible:ring-2">
                <OfferArt
                  artwork={option.key}
                  className="aspect-16/10 w-full"
                />
              </span>
              <span className="text-caption text-muted peer-checked:font-medium peer-checked:text-foreground">
                {option.label}
              </span>
            </label>
          ))}
        </div>
        <p className="text-caption text-muted">
          {artwork
            ? "Shown when the offer has no picture."
            : "Choose one, or upload a picture below."}
        </p>
        {artwork ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => setArtwork(null)}
          >
            No illustration
          </Button>
        ) : null}
      </fieldset>
      <Input
        label="Upload a picture instead"
        type="file"
        accept={IMAGE_TYPES.join(",")}
        hint={
          uploading
            ? "Uploading…"
            : hasImage
              ? "A picture is attached. Choose another file to replace it."
              : "Optional. JPEG or PNG, up to 10 MB, landscape. A picture replaces the illustration."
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

  return {
    element,
    problem,
    payload,
    localPreview,
    hasImage,
    artwork,
    ctaLabel,
    uploading,
  };
}

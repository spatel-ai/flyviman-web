import { useId } from "react";
import { cn } from "@/lib/utils";
import {
  CoastScene,
  EmptyLegScene,
  MountainsScene,
  SkylineScene,
} from "./scenes";

/** The built-in offer illustrations, in the order the admin picker shows them. */
export const OFFER_ARTWORKS = [
  { key: "coast", label: "Coast" },
  { key: "mountains", label: "Mountains" },
  { key: "empty-leg", label: "Empty leg" },
  { key: "skyline", label: "Skyline" },
] as const;

export type OfferArtwork = (typeof OFFER_ARTWORKS)[number]["key"];

const SCENES: Record<OfferArtwork, typeof CoastScene> = {
  coast: CoastScene,
  mountains: MountainsScene,
  "empty-leg": EmptyLegScene,
  skyline: SkylineScene,
};

/** True for a key this build can draw; anything else (null, a newer key) is not. */
export function isOfferArtwork(value: unknown): value is OfferArtwork {
  return typeof value === "string" && Object.hasOwn(SCENES, value);
}

/**
 * An offer's built-in illustration: a decorative 16:10 SVG that fills its
 * box (`className` sizes it) and follows the light and dark themes. Renders
 * nothing for an unknown key. Still by itself: the customer offer card adds
 * the arc's draw-in and the aircraft's hover glide (globals.css).
 */
export function OfferArt({
  artwork,
  className,
}: {
  artwork: string | null | undefined;
  className?: string;
}) {
  // Gradient and mask ids, unique per drawing; colons are not safe in url(#…).
  const id = `art${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (!isOfferArtwork(artwork)) return null;
  const Scene = SCENES[artwork];
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      data-offer-art={artwork}
      className={cn("offer-art", className)}
    >
      <Scene id={id} />
    </svg>
  );
}

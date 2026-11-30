import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import {
  OfferArt,
  isOfferArtwork,
} from "@/components/shared/offer-art/offer-art";
import { buttonClasses } from "@/components/ui/button-classes";
import { HOME } from "@/content/home";
import { env } from "@/lib/env";
import { formatDay } from "@/lib/format/date";
import { getPublicContent, type PublicOffer } from "@/lib/public-content";
import { isInternal } from "@/lib/internal-path";
import { cn } from "@/lib/utils";
import { offerEnd } from "./offer-end";

/** The API serves offer pictures; the browser reaches it at its public origin. */
function imageSrc(path: string): string {
  const base = env.NEXT_PUBLIC_API_URL;
  return /^https?:\/\//.test(base) ? `${new URL(base).origin}${path}` : path;
}

/**
 * Columns from 768 px, by how many offers there are, so no row is left
 * half empty: one offer is a wide card, two and three share the row, four
 * or more are two per row, then four per row from 1280 px.
 */
function gridColumns(count: number): string {
  if (count === 1) return "md:grid-cols-1";
  if (count === 2) return "md:grid-cols-2";
  if (count === 3) return "md:grid-cols-3";
  return "md:grid-cols-2 xl:grid-cols-4";
}

/**
 * Current offers: a section heading, then one card per offer with a
 * picture or a built-in illustration, a title, one line, an optional
 * promotion code with its end date and one button. A row you swipe on
 * phones, a grid from 768 px, every card the same height. Nothing at all
 * when there are none or the content service does not answer. An offer
 * states no price; any price would go through `PriceLabel` as an ESTIMATE.
 */
export async function OfferStrip() {
  const offers = (await getPublicContent("offers")).filter(
    (offer) =>
      isInternal(offer.ctaPath) &&
      // A picture, or an illustration this build can draw: never an empty box.
      (Boolean(offer.imageUrl) || isOfferArtwork(offer.artwork)),
  );
  if (offers.length === 0) return null;
  const wide = offers.length === 1;
  return (
    <section
      aria-labelledby="offers-heading"
      data-testid="offer-strip"
      className="mx-auto max-w-wide px-4 pb-16 md:px-6 md:pb-24 lg:px-8"
    >
      <Reveal variant="slit">
        <h2 id="offers-heading" className="text-h2">
          {HOME.offers.heading}
        </h2>
      </Reveal>
      <p className="mt-2 max-w-reading text-body-lg text-muted">
        {HOME.offers.lead}
      </p>
      <ul
        className={cn(
          // Phones: a row that bleeds to the screen edge and snaps card by
          // card, the next card peeking in. The row scrolls, never the page.
          "-mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2",
          "md:mx-0 md:grid md:auto-rows-fr md:gap-6 md:overflow-visible md:px-0 md:pb-0",
          gridColumns(offers.length),
        )}
      >
        {offers.map((offer, index) => (
          <li
            key={offer.id}
            className="w-5/6 shrink-0 snap-start only:w-full md:w-auto"
          >
            <Reveal index={index} className="h-full">
              <OfferCard offer={offer} wide={wide} />
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OfferCard({ offer, wide }: { offer: PublicOffer; wide: boolean }) {
  const ends = offerEnd(offer);
  return (
    <article
      data-testid="offer-card"
      className={cn(
        "offer-card group relative flex h-full flex-col overflow-hidden rounded-xl bg-surface",
        // A gentle lift on hover (motion level 1); none under reduced motion.
        "transition duration-250 ease-emphasis hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0",
        wide && "md:flex-row",
      )}
    >
      <div
        className={cn(
          "aspect-16/10 w-full shrink-0 overflow-hidden",
          wide && "md:w-1/2",
        )}
      >
        {offer.imageUrl ? (
          // A plain img: the picture comes from the API, not the build.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageSrc(offer.imageUrl)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover transition-transform duration-450 ease-emphasis group-hover:scale-105 motion-reduce:group-hover:scale-100"
          />
        ) : (
          <OfferArt artwork={offer.artwork} className="size-full" />
        )}
      </div>
      <div
        className={cn(
          "flex flex-1 flex-col p-5",
          wide && "md:justify-center md:p-10",
        )}
      >
        <h3 className={wide ? "text-title md:text-h3" : "text-title"}>
          {offer.title}
        </h3>
        <p className="mt-1 text-body-sm text-muted">{offer.body}</p>
        {offer.promoCode || ends ? (
          // Two pieces that wrap as wholes, so a date never breaks in two.
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm">
            {offer.promoCode ? (
              <span className="whitespace-nowrap">
                Code{" "}
                <span className="rounded-md bg-border/50 px-2 py-0.5 font-mono font-semibold">
                  {offer.promoCode}
                </span>
              </span>
            ) : null}
            {ends ? (
              <span className="whitespace-nowrap text-muted">
                Ends {formatDay(ends)}
              </span>
            ) : null}
          </p>
        ) : null}
        <div className={cn("mt-auto pt-4", wide && "md:mt-0 md:pt-6")}>
          <Link
            href={offer.ctaPath}
            className={buttonClasses({
              variant: "secondary",
              size: "md",
              // The whole card answers the pointer; the button keeps the focus ring.
              className: "bg-background after:absolute after:inset-0",
            })}
          >
            {offer.ctaLabel}
          </Link>
        </div>
      </div>
    </article>
  );
}

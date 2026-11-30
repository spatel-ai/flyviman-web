import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { buttonClasses } from "@/components/ui/button-classes";
import { env } from "@/lib/env";
import { formatDay } from "@/lib/format/date";
import { getPublicContent } from "@/lib/public-content";
import { isInternal } from "@/lib/internal-path";
import { offerEnd } from "./offer-end";

/** The API serves offer pictures; the browser reaches it at its public origin. */
function imageSrc(path: string): string {
  const base = env.NEXT_PUBLIC_API_URL;
  return /^https?:\/\//.test(base) ? `${new URL(base).origin}${path}` : path;
}

/**
 * Current offers: a picture, a title, one line, an optional promotion code
 * with its end date and one button. A row you swipe on phones, a grid from
 * 768 px. Nothing at all when there are none or the content service does
 * not answer. An offer states no price; any price would go through
 * `PriceLabel` as an ESTIMATE.
 */
export async function OfferStrip() {
  const offers = (await getPublicContent("offers")).filter((offer) =>
    isInternal(offer.ctaPath),
  );
  if (offers.length === 0) return null;
  return (
    <section
      aria-labelledby="offers-heading"
      data-testid="offer-strip"
      className="mx-auto max-w-wide px-4 pb-16 md:px-6 md:pb-24 lg:px-8"
    >
      <h2 id="offers-heading" className="text-h2">
        Offers
      </h2>
      <ul className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible lg:grid-cols-3">
        {offers.map((offer, index) => {
          const ends = offerEnd(offer);
          return (
            <li
              key={offer.id}
              className="w-[82%] shrink-0 snap-start md:w-auto md:shrink"
            >
              <Reveal
                index={index}
                className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface"
              >
                <div className="aspect-video w-full bg-border/40">
                  {/* A plain img: the picture comes from the API, not the build. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageSrc(offer.imageUrl)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-title font-semibold">{offer.title}</h3>
                  <p className="mt-1 text-body-sm text-muted">{offer.body}</p>
                  {offer.promoCode || ends ? (
                    <p className="mt-3 text-body-sm">
                      {offer.promoCode ? (
                        <>
                          Code{" "}
                          <span className="rounded-md bg-border/50 px-2 py-0.5 font-mono font-semibold">
                            {offer.promoCode}
                          </span>
                        </>
                      ) : null}
                      {ends ? (
                        <span className="text-muted">
                          {offer.promoCode ? " · e" : "E"}nds {formatDay(ends)}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  <div className="mt-auto pt-4">
                    <Link
                      href={offer.ctaPath}
                      className={buttonClasses({
                        variant: "secondary",
                        size: "md",
                      })}
                    >
                      {offer.ctaLabel}
                    </Link>
                  </div>
                </div>
              </Reveal>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

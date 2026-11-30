import { Suspense } from "react";
import { CategoryTiles } from "@/features/home/category-tiles";
import { OfferStrip } from "@/features/home/offer-strip";
import { HomeBanner } from "@/features/home/home-banner";
import { Hero } from "@/features/home/hero";
import { TrustStrip } from "@/features/home/trust-strip";
import { ChatLauncher } from "@/features/home/chat/chat-launcher";
import { PageTransition } from "@/components/motion/page-transition";

export default function HomePage() {
  return (
    <PageTransition>
      <Suspense fallback={null}>
        <HomeBanner />
      </Suspense>
      <Hero />
      <CategoryTiles />
      <Suspense fallback={null}>
        <OfferStrip />
      </Suspense>
      <TrustStrip />
      <ChatLauncher />
    </PageTransition>
  );
}

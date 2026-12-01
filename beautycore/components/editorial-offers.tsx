"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock3 } from "lucide-react";
import { formatPromotionExpiry, formatPromotionPeso, promotionPrice, type SalonPromotion } from "@/lib/promotions";

const offerImages: Record<string, { src: string; alt: string }> = {
  "nail-studio": { src: "/nails.jpg", alt: "A close-up of a finished manicure" },
  "hair-design": { src: "/hairextension.jpg", alt: "Hair styling inspiration" },
  "makeup": { src: "/makeup.png", alt: "Makeup inspiration" },
  "face-laser": { src: "/shop/andreas-treatment-room.jpg", alt: "Inside the salon treatment room" },
  "japanese-head-spa": { src: "/shop/andreas-treatment-corridor.jpg", alt: "The salon treatment area" },
  "massage-therapy": { src: "/shop/andreas-treatment-corridor.jpg", alt: "The salon treatment area" },
};
const salonImage = { src: "/shop/andreas-reception-overview.jpg", alt: "Andrea’s salon reception" };

function countdown(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  if (days) return "Ends in " + days + "d " + hours + "h";
  if (hours) return "Ends in " + hours + "h " + minutes % 60 + "m";
  if (minutes) return "Ends in " + minutes + "m";
  return "Ends in less than a minute";
}

function OfferCard({ offer, remaining }: { offer: SalonPromotion; remaining: number }) {
  const groups = new Set(offer.eligibleServices.map((service) => service.groupId));
  const category = offer.eligibleServices[0]?.groupId;
  const visual = !offer.storewide && groups.size === 1 && category ? offerImages[category] ?? salonImage : salonImage;
  const description = offer.description.trim();
  const subtitle = description && description === description.toUpperCase()
    ? description[0].toUpperCase() + description.slice(1).toLowerCase()
    : description;
  const discount = offer.discountType === "percent"
    ? (offer.discountValue < 0.5 ? offer.discountValue : Math.round(offer.discountValue)) + "% off"
    : "Save " + formatPromotionPeso(offer.discountValue);

  return (
    <article className="editorial-offer">
      <div className="editorial-offer-visual">
        <img src={visual.src} alt={visual.alt} loading="lazy" />
        <span className="editorial-offer-ribbon">{discount}</span>
      </div>
      <div className="editorial-offer-copy">
        <header>
          <h3>{offer.title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </header>
        <details className="editorial-offer-treatments" open>
          <summary>{offer.storewide ? "Included treatments · Storewide" : "Included treatments (" + offer.eligibleServices.length + ")"}</summary>
          <ul tabIndex={offer.eligibleServices.length > 3 ? 0 : undefined} aria-label="Treatment prices">
            {offer.eligibleServices.map((service) => {
              const price = promotionPrice(service.price, offer);
              const from = /^mula\b/i.test(service.price);
              return (
                <li key={service.id}>
                  <span>{service.name}</span>
                  <span className="editorial-offer-leader" aria-hidden="true" />
                  {price && price.savings > 0 ? (
                    <span className="editorial-offer-prices">
                      <s>{formatPromotionPeso(price.base)}</s>
                      <strong>{from && "From "}{formatPromotionPeso(price.final)}</strong>
                      <span className="editorial-offer-saving">Save {formatPromotionPeso(price.savings)}</span>
                    </span>
                  ) : <span>{service.price}</span>}
                </li>
              );
            })}
          </ul>
        </details>
        <footer className="editorial-offer-footer">
          <div>
            <span className="editorial-offer-timer"><Clock3 size={14} aria-hidden="true" />{countdown(remaining)}</span>
            <small>Valid until <time dateTime={offer.expiresAt}>{formatPromotionExpiry(offer.expiresAt)}</time></small>
          </div>
          <Link className="editorial-offer-book" href={"/booking?promo=" + encodeURIComponent(offer.id)}>
            Book with this offer <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </footer>
      </div>
    </article>
  );
}

export function EditorialOffers({ promotions }: { promotions: SalonPromotion[] }) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return (
    <div className={promotions.length > 1 ? "editorial-offers editorial-offers-grid" : "editorial-offers"}>
      {promotions.map((offer) => {
        const remaining = Date.parse(offer.expiresAt) - now;
        return remaining > 0 && <OfferCard key={offer.id} offer={offer} remaining={remaining} />;
      })}
    </div>
  );
}

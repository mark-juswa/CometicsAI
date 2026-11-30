import { parsePrice } from "@/lib/services";

export type PromotionService = {
  id: string;
  name: string;
  serviceType: string;
  groupId: string;
  groupLabel: string;
  price: string;
};

export type SalonPromotion = {
  id: string;
  title: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  storewide: boolean;
  startsAt: string;
  expiresAt: string;
  active: boolean;
  status?: "active" | "inactive" | "upcoming" | "expired";
  eligibleServices: PromotionService[];
};

export function promotionDiscountLabel(promotion: Pick<SalonPromotion, "discountType" | "discountValue">) {
  return promotion.discountType === "percent"
    ? `${promotion.discountValue}% off`
    : `₱${Math.round(promotion.discountValue).toLocaleString("en-PH")} off`;
}

export function promotionPrice(price: string, promotion: Pick<SalonPromotion, "discountType" | "discountValue">) {
  const base = parsePrice(price);
  if (base === null) return null;
  const discount = promotion.discountType === "percent"
    ? Math.round(base * promotion.discountValue / 100)
    : Math.round(promotion.discountValue);
  return { base, savings: Math.min(base, discount), final: Math.max(0, base - discount) };
}

export function formatPromotionPeso(amount: number) {
  return `₱${Math.round(amount).toLocaleString("en-PH")}`;
}

export function promotionPriceExamples(promotion: SalonPromotion, limit: number) {
  return promotion.eligibleServices.flatMap((service) => {
    const price = promotionPrice(service.price, promotion);
    if (!price || price.savings === 0) return [];
    return [{ service, ...price, from: /^mula\b/i.test(service.price) }];
  }).slice(0, limit);
}

const promotionDateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

export function formatPromotionExpiry(expiresAt: string) {
  return `${promotionDateFormat.format(new Date(expiresAt))} PHT`;
}

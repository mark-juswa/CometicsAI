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

import { businessDependencies } from "@/lib/business/server";
import { boundedJson, BusinessError, mutationOrigin } from "@/lib/business/core";

export const dynamic = "force-dynamic";

const PRICE_LABEL = /^(?:(?:Mula\s+)?(?:₱\s*)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?|Libre|Konsultasyon|Price to be confirmed)$/i;
const CATEGORY_MAP = {
  "Hair Design": { serviceType: "hair", groupId: "hair-design", groupLabel: "Hair Design" },
  "Nail Studio": { serviceType: "nail", groupId: "nail-studio", groupLabel: "Nail Studio" },
  "Face & Skin": { serviceType: "aesthetic", groupId: "face-laser", groupLabel: "Face & Laser" },
  "Spa & Wellness": { serviceType: "treatment", groupId: "japanese-head-spa", groupLabel: "Japanese Head Spa" },
} as const;

function responseError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return responseError("Admins only.", 403);
  try {
    mutationOrigin(request, businessDependencies.publicOrigin);
    const body = await boundedJson(request);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const category = typeof body.category === "string" ? body.category : "";
    const price = typeof body.price === "string" ? body.price.trim() : "";
    const group = CATEGORY_MAP[category as keyof typeof CATEGORY_MAP];
    if (name.length < 2 || name.length > 120) return responseError("Enter a service name between 2 and 120 characters.");
    if (!group) return responseError("Choose a valid service category.");
    if (price.length > 60 || !PRICE_LABEL.test(price)) return responseError("Enter a valid peso price, starting price, or consultation label.");
    const service = await businessDependencies.store.createService({ ...group, name, price });
    return Response.json({ service }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof BusinessError) return responseError(error.message, error.status);
    if (error instanceof Error && /unique|duplicate/i.test(error.message)) return responseError("A service with this name already exists in that category.", 409);
    return responseError("The service could not be added.", 400);
  }
}

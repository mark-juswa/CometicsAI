import { randomUUID } from "node:crypto";
import { databaseSql } from "@/db";
import { businessDependencies } from "@/lib/business/server";
import { readPromotionInput } from "@/lib/business/promotion-input";
import { BusinessError, mutationOrigin } from "@/lib/business/core";

export const dynamic = "force-dynamic";

function responseError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function GET() {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return responseError("Admins only.", 403);
  try {
    const promotions = await businessDependencies.store.promotions(false);
    return Response.json({ promotions }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return responseError("Promotions could not be loaded.", 503);
  }
}

export async function POST(request: Request) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return responseError("Admins only.", 403);
  try { mutationOrigin(request, businessDependencies.publicOrigin); }
  catch (error) { return responseError(error instanceof Error ? error.message : "Same-origin request required.", error instanceof BusinessError ? error.status : 403); }
  try {
    const input = await readPromotionInput(request);
    const id = randomUUID();
    await databaseSql.transaction([
      databaseSql.query("INSERT INTO salon_promotions(id,title,description,discount_type,discount_value,storewide,starts_at,expires_at,active) VALUES($1::uuid,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9)", [id,input.title,input.description,input.discountType,input.discountValue,input.storewide,input.startsAt,input.expiresAt,input.active]),
      databaseSql.query("INSERT INTO salon_promotion_services(promotion_id,service_id) SELECT $1::uuid, unnest($2::text[])", [id,input.serviceIds]),
    ]);
    return Response.json({ id }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return responseError(error instanceof Error ? error.message : "Promotion could not be saved.");
  }
}

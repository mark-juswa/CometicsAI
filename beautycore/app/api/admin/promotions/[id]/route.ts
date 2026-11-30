import { databaseSql } from "@/db";
import { businessDependencies } from "@/lib/business/server";
import { readPromotionInput } from "@/lib/business/promotion-input";
import { BusinessError, mutationOrigin } from "@/lib/business/core";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const denied = (message: string, status: number) => Response.json({ error: message }, { status });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return denied("Admins only.", 403);
  try { mutationOrigin(request, businessDependencies.publicOrigin); }
  catch (error) { return denied(error instanceof Error ? error.message : "Same-origin request required.", error instanceof BusinessError ? error.status : 403); }
  try {
    const { id } = await context.params;
    if (!UUID.test(id)) return denied("Promotion not found.", 404);
    const input = await readPromotionInput(request);
    const existing = await databaseSql.query("SELECT id FROM salon_promotions WHERE id=$1::uuid", [id]);
    if (!existing.length) return denied("Promotion not found.", 404);
    await databaseSql.transaction([
      databaseSql.query("UPDATE salon_promotions SET title=$2,description=$3,discount_type=$4,discount_value=$5,storewide=$6,starts_at=$7::timestamptz,expires_at=$8::timestamptz,active=$9,updated_at=now() WHERE id=$1::uuid", [id,input.title,input.description,input.discountType,input.discountValue,input.storewide,input.startsAt,input.expiresAt,input.active]),
      databaseSql.query("DELETE FROM salon_promotion_services WHERE promotion_id=$1::uuid", [id]),
      databaseSql.query("INSERT INTO salon_promotion_services(promotion_id,service_id) SELECT $1::uuid, unnest($2::text[])", [id,input.serviceIds]),
    ]);
    return Response.json({ id }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return denied(error instanceof Error ? error.message : "Promotion could not be saved.", 400);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await businessDependencies.actor();
  if (!actor || actor.role !== "admin") return denied("Admins only.", 403);
  try { mutationOrigin(_request, businessDependencies.publicOrigin); }
  catch (error) { return denied(error instanceof Error ? error.message : "Same-origin request required.", error instanceof BusinessError ? error.status : 403); }
  try {
    const { id } = await context.params;
    if (!UUID.test(id)) return denied("Promotion not found.", 404);
    const rows = await databaseSql.query("DELETE FROM salon_promotions WHERE id=$1::uuid RETURNING id", [id]);
    return rows.length
      ? Response.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } })
      : denied("Promotion not found.", 404);
  } catch {
    return denied("Promotion could not be deleted.", 503);
  }
}

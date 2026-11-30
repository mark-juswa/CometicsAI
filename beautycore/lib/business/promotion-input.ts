import { databaseSql } from "@/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function readPromotionInput(request: Request) {
  const body = await request.json();
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const discountType: unknown = body?.discountType;
  const discountValue = Number(body?.discountValue);
  const storewide = body?.storewide === true;
  const active = body?.active !== false;
  const serviceIds: string[] = [];
  if (Array.isArray(body?.serviceIds)) {
    const uniqueServiceIds = new Set<string>();
    for (const value of body.serviceIds as unknown[]) {
      if (typeof value === "string" && value.length <= 100) uniqueServiceIds.add(value);
    }
    serviceIds.push(...uniqueServiceIds);
  }
  const startsAt = typeof body?.startsAt === "string" ? Date.parse(body.startsAt) : NaN;
  const expiresAt = typeof body?.expiresAt === "string" ? Date.parse(body.expiresAt) : NaN;
  if (!title || title.length > 120 || description.length > 600)
    throw new Error("Add a title (up to 120 characters) and a description no longer than 600 characters.");
  if ((discountType !== "percent" && discountType !== "fixed") || !Number.isFinite(discountValue) || discountValue <= 0 || discountValue > 10000000 || (discountType === "percent" && discountValue > 100))
    throw new Error("Choose a valid percentage or peso discount.");
  if (!Number.isFinite(startsAt) || !Number.isFinite(expiresAt) || expiresAt <= startsAt)
    throw new Error("Choose valid start and expiry times; expiry must be later than the start.");
  if (!storewide && (serviceIds.length === 0 || serviceIds.length > 120))
    throw new Error("Choose at least one treatment, or mark this offer as storewide.");
  if (storewide && serviceIds.length > 0)
    throw new Error("Storewide offers apply to all active services; clear the service selection.");
  if (serviceIds.some((value) => !UUID.test(value)))
    throw new Error("One or more selected services are invalid.");
  if (serviceIds.length) {
    const rows = await databaseSql.query("SELECT id FROM salon_services WHERE active AND id=ANY($1::text[])", [serviceIds]);
    if (rows.length !== serviceIds.length) throw new Error("One or more selected services are no longer available.");
  }
  return {
    title,
    description,
    discountType,
    discountValue,
    storewide,
    active,
    serviceIds,
    startsAt: new Date(startsAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

import { inventoryApi } from "@/lib/business/inventory";
import { businessDependencies } from "@/lib/business/server";
import { databaseSql } from "@/db";
export const dynamic = "force-dynamic";
const run = (request: Request) =>
  inventoryApi(request, "incidents", {
    actor: businessDependencies.actor,
    publicOrigin: businessDependencies.publicOrigin,
    query: (text, values = []) => databaseSql.query(text, values),
  });
export const GET = run;
export const POST = run;

export const PATCH = run;

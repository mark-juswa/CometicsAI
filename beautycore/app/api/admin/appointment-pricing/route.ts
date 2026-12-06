import { appointmentPricingApi } from "@/lib/business/commission-reports";
import { businessDependencies } from "@/lib/business/server";
import { databaseSql } from "@/db";
export const dynamic = "force-dynamic";
export const POST = (request: Request) =>
  appointmentPricingApi(request, {
    actor: businessDependencies.actor,
    publicOrigin: businessDependencies.publicOrigin,
    query: (text, values = []) => databaseSql.query(text, values),
  });

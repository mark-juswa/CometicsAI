import { commissionReportApi } from "@/lib/business/commission-reports";
import { businessDependencies } from "@/lib/business/server";
import { databaseSql } from "@/db";

export const dynamic = "force-dynamic";
export const GET = (request: Request) => commissionReportApi(request, "stylist", {
  actor: businessDependencies.actor,
  publicOrigin: businessDependencies.publicOrigin,
  query: (text, values = []) => databaseSql.query(text, values),
});

import { fail, paging } from "./core";
import {
  historyAction,
  privateJson,
  type HistoryDependencies,
} from "./customer-history";

/** All non-cancelled, priced appointments with money still outstanding. */
export function paymentBalances(request: Request, deps: HistoryDependencies) {
  return historyAction(request, deps, "admin", async () => {
    if (request.method !== "GET") fail("Operation not found.", 404);
    const params = new URL(request.url).searchParams;
    const { page, offset } = paging(params);
    const q = (params.get("q") ?? "").trim();
    const status = params.get("status") ?? "all";
    if (q.length > 160 || !["all", "unpaid", "partial"].includes(status))
      fail("Choose valid payment filters.");
    const [snapshot] = await deps.query(
      `WITH paid AS (
      SELECT appointment_id,sum(amount) AS amount FROM appointment_payments GROUP BY appointment_id
    ), balances AS (
      SELECT a.id,a.client_id AS "clientId",cl.name AS "clientName",s.name AS "stylistName",
        a.service_name AS "serviceName",a.status,a.appointment_date AT TIME ZONE 'UTC' AS "appointmentDate",
        a.total_price AS "totalPrice",coalesce(p.amount,0)::float8 AS "paidAmount",
        (a.total_price-coalesce(p.amount,0))::float8 AS "balance"
      FROM appointments a JOIN users cl ON cl.id=a.client_id LEFT JOIN users s ON s.id=a.stylist_id
      LEFT JOIN paid p ON p.appointment_id=a.id
      WHERE a.status<>'cancelled' AND a.total_price IS NOT NULL AND a.total_price>coalesce(p.amount,0)
    ), filtered AS (
      SELECT * FROM balances WHERE ($1='' OR position(lower($1) IN lower(concat_ws(' ',"clientName","serviceName","stylistName",id::text)))>0)
      AND ($2='all' OR ($2='unpaid' AND "paidAmount"=0) OR ($2='partial' AND "paidAmount">0))
    ) SELECT (SELECT count(*)::int FROM filtered) AS total,
      (SELECT coalesce(sum(balance),0)::float8 FROM filtered) AS "outstandingTotal",
      coalesce((SELECT json_agg(x ORDER BY x."appointmentDate",x.id) FROM
        (SELECT * FROM filtered ORDER BY "appointmentDate",id LIMIT 12 OFFSET $3) x),'[]'::json) AS appointments`,
      [q, status, offset],
    );
    return privateJson({ ...snapshot, page });
  });
}

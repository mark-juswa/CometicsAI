import {
  boundedJson,
  BusinessError,
  PRIVATE,
  day,
  fail,
  id,
  mutationOrigin,
} from "./core";
import { salonDay } from "./dates";
import type { Actor } from "./core";
import type { Query } from "./store";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: PRIVATE });
type Dependencies = {
  actor: () => Promise<Actor | null>;
  query: Query;
  publicOrigin?: string;
};
const money = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;
const total = (rows: Record<string, any>[], field: string) =>
  money(rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0));

/** All sections come from one PostgreSQL statement and therefore one consistent snapshot. */
export async function commissionReportApi(
  request: Request,
  scope: "admin" | "stylist",
  deps: Dependencies,
) {
  try {
    const actor = await deps.actor();
    if (!actor) fail("Sign in to continue.", 401);
    if (request.method !== "GET") fail("Operation not found.", 404);
    if (scope === "admin" && actor.role !== "admin")
      fail("Administrator access required.", 403);
    if (scope === "stylist" && actor.role !== "stylist")
      fail("Aesthetician access required.", 403);
    const params = new URL(request.url).searchParams;
    const allowed = ["from", "to", "stylistId", "serviceType", "paymentStatus"];
    if ([...params.keys()].some((key) => !allowed.includes(key)))
      fail("Unsupported report filter.");
    const from = day(params.get("from") ?? salonDay()),
      to = day(params.get("to") ?? from);
    const span = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (span < 0 || span > 365) fail("Choose a date range of up to 366 days.");
    if (
      scope === "stylist" &&
      params.get("stylistId") &&
      params.get("stylistId") !== actor.id
    )
      fail("You can only view your own earnings.", 403);
    const stylistId =
      scope === "stylist"
        ? actor.id
        : params.get("stylistId")
          ? id(params.get("stylistId"))
          : null;
    const serviceType = params.get("serviceType") || null,
      paymentStatus = params.get("paymentStatus") || null;
    if (
      serviceType &&
      !["hair", "nail", "makeup", "treatment", "aesthetic", "massage"].includes(
        serviceType,
      )
    )
      fail("Choose a valid service category.");
    if (
      paymentStatus &&
      !["Paid", "Partially paid", "Unpaid", "Unpriced"].includes(paymentStatus)
    )
      fail("Choose a valid payment status.");
    const [snapshot] = await deps.query(
      `WITH bounds AS (
      SELECT $1::date::timestamp AT TIME ZONE 'Asia/Manila' AS start_at,($2::date+1)::timestamp AT TIME ZONE 'Asia/Manila' AS end_at
    ), paid AS (SELECT appointment_id,sum(amount) AS amount FROM appointment_payments GROUP BY appointment_id),
    services AS (
      SELECT a.id AS "appointmentId",a.stylist_id AS "stylistId",coalesce(s.name,'Unassigned') AS "stylistName",cl.name AS "clientName",
      a.service_name AS "serviceName",a.service_type AS "serviceType",a.completed_at AS "serviceDate",a.total_price AS "finalAmount",
      coalesce(pr.original_amount,a.total_price) AS "originalAmount",coalesce(pr.discount_amount,0) AS "discountAmount",
      coalesce(p.amount,0)::float8 AS "paidAmount",CASE WHEN a.total_price IS NULL THEN NULL ELSE greatest(a.total_price-coalesce(p.amount,0),0)::float8 END AS "outstandingAmount",
      c.earned_at AS "earnedAt",c.eligible_service_amount::float8 AS "eligibleAmount",c.commission_amount::float8 AS "commissionAmount",(c.appointment_id IS NOT NULL) AS "hasCommission",
      CASE WHEN a.total_price IS NOT NULL AND coalesce(p.amount,0)>0 AND coalesce(p.amount,0)<a.total_price AND c.appointment_id IS NULL THEN round(a.total_price*0.30,2)::float8 ELSE 0::float8 END AS "estimatedCommissionAmount",
      CASE WHEN a.total_price IS NULL THEN 'Unpriced' WHEN coalesce(p.amount,0)>=a.total_price THEN 'Paid' WHEN coalesce(p.amount,0)>0 THEN 'Partially paid' ELSE 'Unpaid' END AS "paymentStatus"
      FROM appointments a LEFT JOIN users s ON s.id=a.stylist_id JOIN users cl ON cl.id=a.client_id
      LEFT JOIN paid p ON p.appointment_id=a.id LEFT JOIN appointment_pricing pr ON pr.appointment_id=a.id AND pr.original_amount-pr.discount_amount=a.total_price
      LEFT JOIN appointment_commissions c ON c.appointment_id=a.id AND c.is_eligible
      CROSS JOIN bounds b WHERE a.status='completed' AND a.completed_at>=b.start_at AND a.completed_at<b.end_at
      AND ($3::uuid IS NULL OR a.stylist_id=$3) AND ($4::text IS NULL OR a.service_type=$4)
    ), sales AS (SELECT * FROM services WHERE $5::text IS NULL OR "paymentStatus"=$5),
    earnings AS (
      SELECT c.appointment_id AS "appointmentId",c.appointment_id AS "transactionId",c.stylist_id AS "stylistId",s.name AS "stylistName",a.completed_at AS "serviceDate",c.earned_at AS "earnedAt",
      a.service_name AS "serviceName",a.service_type AS "serviceType",c.original_service_amount AS "originalAmount",c.discount_amount AS "discountAmount",c.eligible_service_amount AS "eligibleAmount",
      c.commission_rate::float8 AS "commissionRate",c.commission_amount::float8 AS "commissionAmount",c.company_share::float8 AS "companyShare",coalesce(p.amount,0)::float8 AS "paidAmount",'Paid'::text AS "paymentStatus",cl.name AS "clientName"
      FROM appointment_commissions c JOIN appointments a ON a.id=c.appointment_id JOIN users s ON s.id=c.stylist_id JOIN users cl ON cl.id=a.client_id LEFT JOIN paid p ON p.appointment_id=a.id CROSS JOIN bounds b
      WHERE c.is_eligible AND c.earned_at>=b.start_at AND c.earned_at<b.end_at AND ($3::uuid IS NULL OR c.stylist_id=$3) AND ($4::text IS NULL OR a.service_type=$4) AND ($5::text IS NULL OR $5='Paid')
    ), receipts AS (
      SELECT p.id,p.appointment_id AS "appointmentId",p.created_at AS "receivedAt",p.amount,p.method,p.reference,a.service_name AS "serviceName",a.service_type AS "serviceType",a.status AS "appointmentStatus",a.stylist_id AS "stylistId",coalesce(s.name,'Unassigned') AS "stylistName",cl.name AS "clientName",u.name AS "recordedBy"
      FROM appointment_payments p JOIN appointments a ON a.id=p.appointment_id JOIN users cl ON cl.id=a.client_id JOIN users u ON u.id=p.recorded_by LEFT JOIN users s ON s.id=a.stylist_id LEFT JOIN paid on paid.appointment_id=a.id CROSS JOIN bounds b
      WHERE p.created_at>=b.start_at AND p.created_at<b.end_at AND ($3::uuid IS NULL OR a.stylist_id=$3) AND ($4::text IS NULL OR a.service_type=$4)
      AND ($5::text IS NULL OR (CASE WHEN a.total_price IS NULL THEN 'Unpriced' WHEN coalesce(paid.amount,0)>=a.total_price THEN 'Paid' WHEN coalesce(paid.amount,0)>0 THEN 'Partially paid' ELSE 'Unpaid' END)=$5)
    ) SELECT statement_timestamp() AS "generatedAt",
      coalesce((SELECT json_agg(x ORDER BY x."serviceDate",x."appointmentId") FROM sales x),'[]'::json) AS sales,
      coalesce((SELECT json_agg(x ORDER BY x."earnedAt",x."appointmentId") FROM earnings x),'[]'::json) AS transactions,
      coalesce((SELECT json_agg(x ORDER BY x."receivedAt",x.id) FROM receipts x),'[]'::json) AS payments,
      coalesce((SELECT json_agg(x ORDER BY x.name,x.id) FROM (SELECT u.id,u.name,u.is_active AS "isActive",coalesce((SELECT json_agg(ss.service_type ORDER BY ss.service_type) FROM stylist_specialties ss WHERE ss.stylist_id=u.id),'[]'::json) AS specialties FROM users u WHERE u.role='stylist' AND ($3::uuid IS NULL OR u.id=$3)) x),'[]'::json) AS roster,
      (SELECT count(*)::int FROM appointments WHERE status='completed' AND completed_at IS NULL AND ($3::uuid IS NULL OR stylist_id=$3) AND ($4::text IS NULL OR service_type=$4)) AS "undatedLegacyServices"`,
      [from, to, stylistId, serviceType, paymentStatus],
    );
    const sales = snapshot.sales as Record<string, any>[],
      transactions = snapshot.transactions as Record<string, any>[],
      payments = snapshot.payments as Record<string, any>[],
      roster = snapshot.roster as Record<string, any>[];
    const aggregate = (
      salesRows: Record<string, any>[],
      earnedRows: Record<string, any>[],
      receiptRows: Record<string, any>[],
    ) => ({
      completedServices: salesRows.length,
      paidServices: earnedRows.length,
      grossServiceSales: total(salesRows, "originalAmount"),
      discounts: total(salesRows, "discountAmount"),
      totalSales: total(salesRows, "finalAmount"),
      outstandingBalance: total(salesRows, "outstandingAmount"),
      unpricedServices: salesRows.filter((r) => r.finalAmount === null).length,
      unpaidServices: salesRows.filter((r) =>
        ["Unpaid", "Partially paid"].includes(r.paymentStatus),
      ).length,
      eligibleServiceSales: total(earnedRows, "eligibleAmount"),
      commissions: total(earnedRows, "commissionAmount"),
      estimatedCommissions: total(salesRows, "estimatedCommissionAmount"),
      companyServiceShare: total(earnedRows, "companyShare"),
      collectedPayments: total(receiptRows, "amount"),
      commissionRate: 0.3,
    });
    const staff = roster.map((person) => ({
      stylistId: person.id,
      stylistName: person.name,
      isActive: person.isActive,
      ...aggregate(
        sales.filter((r) => r.stylistId === person.id),
        transactions.filter((r) => r.stylistId === person.id),
        payments.filter((r) => r.stylistId === person.id),
      ),
    }));
    if (
      sales.some((r) => r.stylistId === null) ||
      payments.some((r) => r.stylistId === null)
    )
      staff.push({
        stylistId: null,
        stylistName: "Unassigned",
        isActive: false,
        ...aggregate(
          sales.filter((r) => r.stylistId === null),
          [],
          payments.filter((r) => r.stylistId === null),
        ),
      });
    const dayOf = (value: string) => salonDay(new Date(value));
    const daily = [];
    for (
      let date = from;
      date <= to;
      date = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)
    )
      daily.push({
        date,
        ...aggregate(
          sales.filter((r) => dayOf(r.serviceDate) === date),
          transactions.filter((r) => dayOf(r.earnedAt) === date),
          payments.filter((r) => dayOf(r.receivedAt) === date),
        ),
      });
    return json({
      period: { from, to, timeZone: "Asia/Manila" },
      generatedAt: snapshot.generatedAt,
      filters: { stylistId, serviceType, paymentStatus },
      summary: aggregate(sales, transactions, payments),
      staff,
      sales,
      transactions,
      payments,
      daily,
      stylistOptions: scope === "admin" ? roster : [],
      undatedLegacyServices: Number(snapshot.undatedLegacyServices),
      dateBasis:
        "Sales use the actual completion date. Commissions use the eligibility date after completion and full payment. Receipts use the actual payment date.",
      dailyBasis:
        "Earned commission = paid eligible sales × 30%, calculated per service after discounts. Paid eligible sales appear on the date commission is confirmed after completion and full payment, which may differ from the service completion date. Unpaid and partially paid services do not earn commission yet.",
      amountBasis:
        "Company service share is paid eligible service sales less staff commissions, before business expenses. It is not net profit.",
    });
  } catch (error) {
    if (error instanceof BusinessError)
      return json({ error: error.message }, error.status);
    return json({ error: "Financial report could not be loaded." }, 503);
  }
}

export async function appointmentPricingApi(
  request: Request,
  deps: Dependencies,
) {
  try {
    const actor = await deps.actor();
    if (!actor) fail("Sign in to continue.", 401);
    if (actor.role !== "admin") fail("Administrator access required.", 403);
    if (request.method !== "POST") fail("Operation not found.", 404);
    mutationOrigin(request, deps.publicOrigin);
    const body = await boundedJson(request, 8192);
    if (
      Object.keys(body).some(
        (k) =>
          ![
            "appointmentId",
            "originalAmount",
            "discountAmount",
            "reason",
          ].includes(k),
      )
    )
      fail("Unexpected pricing field.");
    const appointmentId = id(body.appointmentId);
    for (const key of ["originalAmount", "discountAmount"])
      if (
        typeof body[key] !== "number" ||
        !Number.isSafeInteger(body[key]) ||
        Number(body[key]) < 0 ||
        Number(body[key]) > 100000000
      )
        fail("Enter valid amounts in whole Philippine pesos.");
    if (Number(body.discountAmount) > Number(body.originalAmount))
      fail("Discount cannot exceed the original amount.");
    if (
      typeof body.reason !== "string" ||
      !body.reason.trim() ||
      body.reason.length > 1000
    )
      fail("Enter the reason for the price or discount.");
    await deps.query(
      "SELECT beautycore_set_appointment_pricing($1,$2,$3,$4,$5)",
      [
        appointmentId,
        actor.id,
        body.originalAmount,
        body.discountAmount,
        body.reason.trim(),
      ],
    );
    return json({ saved: true });
  } catch (error) {
    if (error instanceof BusinessError)
      return json({ error: error.message }, error.status);
    const e = error as { code?: string; message?: string };
    return json(
      {
        error: e.message?.includes("price_below_recorded_payments")
          ? "The final amount cannot be lower than payments already received."
          : "Pricing could not be saved. Refresh the appointment and try again.",
      },
      e.code?.startsWith("23") ? 409 : 503,
    );
  }
}

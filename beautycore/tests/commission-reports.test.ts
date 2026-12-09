import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { applySavedLookMigrations } from "../scripts/saved-look-migrations";
import { commissionReportApi } from "../lib/business/commission-reports";
import { salonDay } from "../lib/business/dates";

const C = "11111111-1111-4111-8111-111111111111",
  S = "33333333-3333-4333-8333-333333333333",
  S2 = "44444444-4444-4444-8444-444444444444",
  A = "55555555-5555-4555-8555-555555555555";
let db: PGlite,
  actor: string | null = A;
const query = async (sql: string, values: unknown[] = []) =>
  (await db.query<Record<string, unknown>>(sql, values)).rows;
const deps = {
  actor: async () =>
    actor
      ? ((
          await query("SELECT id,role FROM users WHERE id=$1 AND is_active", [
            actor,
          ])
        )[0] as { id: string; role: "admin" | "stylist" | "client" } | null)
      : null,
  query,
};
function request(path: string, method = "GET", body?: unknown) {
  return new Request("http://localhost:3000" + path, {
    method,
    headers: {
      Origin: "http://localhost:3000",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function service(
  stylist = S,
  price = 1000,
  completedAt: string | null = null,
) {
  const [row] = await query(
    "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,total_price,status,completed_at) VALUES($1,$2,'Completed service','hair',clock_timestamp(),$3,'completed',coalesce($4::timestamptz,clock_timestamp())) RETURNING id",
    [C, stylist, price, completedAt],
  );
  return String(row.id);
}
async function pay(appointment: string, amount: number) {
  return query(
    "SELECT beautycore_record_payment($1,$2,$3,$4,'cash',NULL,$5::uuid) AS id",
    [C, appointment, A, amount, randomUUID()],
  );
}
test.before(async () => {
  db = new PGlite();
  await db.exec(readFileSync("tests/fixtures/business-base.sql", "utf8"));
  await applySavedLookMigrations((statements) =>
    db.transaction(async (tx) => {
      for (const sql of statements) await tx.query(sql);
    }),
  );
});
test.beforeEach(async () => {
  actor = A;
  await db.exec("TRUNCATE users CASCADE");
  for (const [id, role, name] of [
    [C, "client", "Client"],
    [S, "stylist", "Stylist One"],
    [S2, "stylist", "Stylist Two"],
    [A, "admin", "Admin"],
  ])
    await query(
      "INSERT INTO users(id,email,name,password_hash,role) VALUES($1,$2,$3,'fixture',$4)",
      [id, id + "@example.invalid", name, role],
    );
});
test.after(async () => {
  await db.close();
});

test("commission is created once after full payment, whether payment or completion comes first", async () => {
  const appt = await service();
  await pay(appt, 500);
  assert.equal(
    Number(
      (await query("SELECT count(*) AS n FROM appointment_commissions"))[0].n,
    ),
    0,
  );
  await pay(appt, 500);
  const [row] = await query(
    "SELECT original_service_amount,eligible_service_amount,commission_amount,company_share FROM appointment_commissions WHERE appointment_id=$1",
    [appt],
  );
  assert.deepEqual(
    [
      Number(row.original_service_amount),
      Number(row.eligible_service_amount),
      Number(row.commission_amount),
      Number(row.company_share),
    ],
    [1000, 1000, 300, 700],
  );
  await pay(appt, 1).catch(() => []);
  assert.equal(
    Number(
      (
        await query(
          "SELECT count(*) AS n FROM appointment_commissions WHERE appointment_id=$1",
          [appt],
        )
      )[0].n,
    ),
    1,
  );
  const second = await service(S2, 2000);
  await pay(second, 2000);
  const [lines] = await query(
    "SELECT count(*) AS n FROM appointment_commissions",
  );
  assert.equal(Number(lines.n), 2);
});
test("earnings endpoints enforce own-stylist and admin-only access", async () => {
  const appt = await service(S, 1500);
  await pay(appt, 1500);
  const path = `?from=${salonDay()}&to=${salonDay()}`;
  actor = S;
  let response = await commissionReportApi(
    request("/api/stylist/earnings" + path),
    "stylist",
    deps,
  );
  assert.equal(response.status, 200, await response.clone().text());
  let report = await response.json();
  assert.equal(report.transactions.length, 1);
  assert.equal(report.transactions[0].commissionAmount, 450);
  actor = S2;
  response = await commissionReportApi(
    request("/api/stylist/earnings" + path),
    "stylist",
    deps,
  );
  report = await response.json();
  assert.equal(report.transactions.length, 0);
  actor = C;
  assert.equal(
    (
      await commissionReportApi(
        request("/api/admin/commissions" + path),
        "admin",
        deps,
      )
    ).status,
    403,
  );
  actor = S;
  assert.equal(
    (
      await commissionReportApi(
        request("/api/admin/commissions" + path),
        "admin",
        deps,
      )
    ).status,
    403,
  );
  actor = A;
  response = await commissionReportApi(
    request("/api/admin/commissions" + path),
    "admin",
    deps,
  );
  assert.equal(response.status, 200);
  report = await response.json();
  assert.equal(report.summary.commissions, 450);
  assert.equal(report.summary.companyServiceShare, 1050);
});
import { appointmentPricingApi } from "../lib/business/commission-reports";

test("financial report separates completed sales, actual receipts, unpaid balances and every stylist", async () => {
  const paid = await service(S, 999);
  await pay(paid, 999);
  const unpaid = await service(S, 500);
  const partial = await service(S2, 1200);
  await pay(partial, 200);
  const report = await (
    await commissionReportApi(request("/api/admin/commissions"), "admin", deps)
  ).json();
  assert.equal(report.summary.totalSales, 2699);
  assert.equal(report.summary.collectedPayments, 1199);
  assert.equal(report.summary.outstandingBalance, 1500);
  assert.equal(report.summary.commissions, 299.7);
  assert.equal(report.summary.companyServiceShare, 699.3);
  assert.equal(report.sales.length, 3);
  assert.equal(report.payments.length, 2);
  assert.equal(
    report.staff.find((r: any) => r.stylistId === S).totalSales,
    1499,
  );
  assert.equal(
    report.staff.find((r: any) => r.stylistId === S2).commissions,
    0,
  );
  assert.equal(report.daily.length, 1);
  assert.equal(report.daily[0].commissions, 299.7);
  assert.equal(
    report.sales.find((r: any) => r.appointmentId === unpaid).paymentStatus,
    "Unpaid",
  );
  const filtered = await (
    await commissionReportApi(
      request(
        "/api/admin/commissions?stylistId=" +
          S2 +
          "&paymentStatus=Partially%20paid",
      ),
      "admin",
      deps,
    )
  ).json();
  assert.equal(filtered.summary.totalSales, 1200);
  assert.equal(filtered.summary.collectedPayments, 200);
  assert.equal(filtered.summary.commissions, 0);
});
test("discounts retain original price, update the 30/70 split, and cannot undercut existing receipts", async () => {
  const appt = await service(S, 1000);
  let response = await appointmentPricingApi(
    request("/api/admin/appointment-pricing", "POST", {
      appointmentId: appt,
      originalAmount: 1000,
      discountAmount: 101,
      reason: "Approved discount",
    }),
    deps,
  );
  assert.equal(response.status, 200, await response.clone().text());
  await pay(appt, 899);
  let report = await (
    await commissionReportApi(request("/api/admin/commissions"), "admin", deps)
  ).json();
  assert.equal(report.summary.grossServiceSales, 1000);
  assert.equal(report.summary.discounts, 101);
  assert.equal(report.summary.totalSales, 899);
  assert.equal(report.summary.commissions, 269.7);
  assert.equal(report.summary.companyServiceShare, 629.3);
  response = await appointmentPricingApi(
    request("/api/admin/appointment-pricing", "POST", {
      appointmentId: appt,
      originalAmount: 1000,
      discountAmount: 200,
      reason: "Too large discount",
    }),
    deps,
  );
  assert.equal(response.status, 409);
  assert.equal(
    Number(
      (
        await query("SELECT total_price FROM appointments WHERE id=$1", [appt])
      )[0].total_price,
    ),
    899,
  );
  assert.equal(
    Number(
      (
        await query(
          "SELECT count(*) AS n FROM appointment_pricing_changes WHERE appointment_id=$1",
          [appt],
        )
      )[0].n,
    ),
    1,
  );
  actor = S;
  assert.equal(
    (
      await appointmentPricingApi(
        request("/api/admin/appointment-pricing", "POST", {}),
        deps,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await commissionReportApi(
        request("/api/stylist/earnings?stylistId=" + S2),
        "stylist",
        deps,
      )
    ).status,
    403,
  );
});
test("Manila midnight assigns completion, commission earning and receipt dates independently", async () => {
  const appt = await service(S, 1000, "2030-10-16T15:59:59Z");
  await pay(appt, 1000);
  await query(
    "UPDATE appointment_commissions SET earned_at='2030-10-16T16:00:00Z' WHERE appointment_id=$1",
    [appt],
  );
  await query(
    "UPDATE appointment_payments SET created_at='2030-10-16T16:00:00Z' WHERE appointment_id=$1",
    [appt],
  );
  const today = await (
    await commissionReportApi(
      request("/api/admin/commissions?from=2030-10-17&to=2030-10-17"),
      "admin",
      deps,
    )
  ).json();
  assert.equal(today.summary.totalSales, 0);
  assert.equal(today.summary.commissions, 300);
  assert.equal(today.summary.collectedPayments, 1000);
  assert.equal(today.daily[0].eligibleServiceSales, 1000);
  assert.equal(today.daily[0].commissions, 300);
  const previous = await (
    await commissionReportApi(
      request("/api/admin/commissions?from=2030-10-16&to=2030-10-16"),
      "admin",
      deps,
    )
  ).json();
  assert.equal(previous.summary.totalSales, 1000);
  assert.equal(previous.summary.commissions, 0);
  assert.equal(previous.summary.collectedPayments, 0);
  assert.equal(previous.daily[0].eligibleServiceSales, 0);
  assert.equal(previous.daily[0].commissions, 0);
  const empty = await (
    await commissionReportApi(
      request("/api/admin/commissions?from=2031-01-01&to=2031-01-02"),
      "admin",
      deps,
    )
  ).json();
  assert.equal(empty.summary.totalSales, 0);
  assert.equal(empty.daily.length, 2);
  assert.ok(empty.staff.every((r: any) => r.commissions === 0));
});

test("admin and aesthetician daily commission uses the paid eligible base when services and payments fall on different days", async () => {
  const paidVisits = [
    { amount: 298, completed: "2026-12-01", earned: "2026-12-01" },
    { amount: 650, completed: "2026-12-01", earned: "2026-12-08" },
    { amount: 298, completed: "2026-12-03", earned: "2026-12-09" },
  ];
  for (const visit of paidVisits) {
    const appointment = await service(S, visit.amount, visit.completed + "T04:00:00Z");
    await pay(appointment, visit.amount);
    await query(
      "UPDATE appointment_commissions SET earned_at=$2::timestamptz WHERE appointment_id=$1",
      [appointment, visit.earned + "T05:00:00Z"],
    );
    await query(
      "UPDATE appointment_payments SET created_at=$2::timestamptz WHERE appointment_id=$1",
      [appointment, visit.earned + "T05:00:00Z"],
    );
  }
  await service(S, 750, "2026-12-09T04:00:00Z");
  const partial = await service(S, 400, "2026-12-09T04:00:00Z");
  await pay(partial, 100);
  let adminDaily;
  for (const scope of ["admin", "stylist"] as const) {
    actor = scope === "admin" ? A : S;
    const response = await commissionReportApi(
      request(`/api/${scope === "admin" ? "admin/commissions" : "stylist/earnings"}?from=2026-12-01&to=2026-12-09`),
      scope,
      deps,
    );
    assert.equal(response.status, 200);
    const report = await response.json();
    const day = (date: string) => report.daily.find((row: any) => row.date === date);
    assert.deepEqual(
      [day("2026-12-01").totalSales, day("2026-12-01").eligibleServiceSales, day("2026-12-01").commissions],
      [948, 298, 89.4],
    );
    assert.deepEqual(
      [day("2026-12-08").totalSales, day("2026-12-08").eligibleServiceSales, day("2026-12-08").commissions],
      [0, 650, 195],
    );
    assert.deepEqual(
      [day("2026-12-09").totalSales, day("2026-12-09").eligibleServiceSales, day("2026-12-09").commissions],
      [1150, 298, 89.4],
    );
    for (const row of report.daily)
      assert.equal(row.commissions, Math.round(row.eligibleServiceSales * 30) / 100);
    assert.equal(report.summary.eligibleServiceSales, 1246);
    assert.equal(report.summary.commissions, 373.8);
    assert.equal(report.transactions.length, 3);
    assert.equal(report.sales.find((row: any) => row.appointmentId === partial).hasCommission, false);
    assert.equal(report.sales.find((row: any) => row.appointmentId === partial).estimatedCommissionAmount, 120);
    assert.match(report.dailyBasis, /paid eligible sales × 30%/);
    if (scope === "admin") adminDaily = report.daily;
    else assert.deepEqual(report.daily, adminDaily);
  }
});
test("payment before completion creates commission only when the service actually completes", async () => {
  await query("INSERT INTO stylist_specialties VALUES($1,'hair')", [S]);
  await query("SELECT beautycore_set_work($1,true,$2::jsonb)", [
    S,
    JSON.stringify(
      Array.from({ length: 7 }, (_, day) => ({
        day,
        start: "09:00",
        end: "17:00",
      })),
    ),
  ]);
  const [row] = await query(
    "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,total_price,status) VALUES($1,$2,'Awaiting work','hair','2030-10-17T02:00:00',777,'confirmed') RETURNING id",
    [C, S],
  );
  const appt = String(row.id);
  await pay(appt, 777);
  assert.equal(
    (
      await query(
        "SELECT * FROM appointment_commissions WHERE appointment_id=$1",
        [appt],
      )
    ).length,
    0,
  );
  await query(
    "SELECT * FROM beautycore_complete_appointment_with_batches($1,$2,'stylist','[]'::jsonb)",
    [appt, S],
  );
  const [commission] = await query(
    "SELECT commission_amount,company_share FROM appointment_commissions WHERE appointment_id=$1",
    [appt],
  );
  assert.equal(Number(commission.commission_amount), 233.1);
  assert.equal(Number(commission.company_share), 543.9);
});

test("a corrected price that creates an unpaid balance suspends commission until the remaining payment arrives", async () => {
  const appt = await service(S, 1000);
  await pay(appt, 1000);
  const response = await appointmentPricingApi(
    request("/api/admin/appointment-pricing", "POST", {
      appointmentId: appt,
      originalAmount: 1500,
      discountAmount: 0,
      reason: "Corrected final service price",
    }),
    deps,
  );
  assert.equal(response.status, 200);
  let report = await (
    await commissionReportApi(request("/api/admin/commissions"), "admin", deps)
  ).json();
  assert.equal(report.summary.totalSales, 1500);
  assert.equal(report.summary.outstandingBalance, 500);
  assert.equal(report.summary.commissions, 0);
  assert.equal(
    (
      await query(
        "SELECT * FROM appointment_commissions WHERE appointment_id=$1",
        [appt],
      )
    ).length,
    1,
  );
  await pay(appt, 500);
  report = await (
    await commissionReportApi(request("/api/admin/commissions"), "admin", deps)
  ).json();
  assert.equal(report.summary.commissions, 450);
  assert.equal(report.summary.companyServiceShare, 1050);
  assert.equal(
    (
      await query(
        "SELECT * FROM appointment_commissions WHERE appointment_id=$1",
        [appt],
      )
    ).length,
    1,
  );
});

test("repeatable commission migration includes dated paid history without inventing dates or rewriting existing commission snapshots", async () => {
  const dated = await service(S, 999, "2026-11-01T02:00:00Z");
  await pay(dated, 999);
  await query(
    "UPDATE appointment_payments SET created_at='2026-11-02T03:00:00Z' WHERE appointment_id=$1",
    [dated],
  );
  const [undated] = await query(
    "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,total_price,status) VALUES($1,$2,'Legacy undated','hair','2026-10-01',500,'completed') RETURNING id",
    [C, S],
  );
  await pay(String(undated.id), 500);
  await query("DELETE FROM appointment_commissions");
  const statements = readFileSync(
    "db/migrations/0023_service_commissions.sql",
    "utf8",
  )
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) await query(sql);
  const rows = await query("SELECT * FROM appointment_commissions");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].appointment_id, dated);
  assert.equal(
    new Date(String(rows[0].earned_at)).toISOString(),
    "2026-11-02T03:00:00.000Z",
  );
  assert.equal(Number(rows[0].commission_amount), 299.7);
  for (const sql of statements) await query(sql);
  assert.deepEqual(await query("SELECT * FROM appointment_commissions"), rows);
  const report = await (
    await commissionReportApi(
      request("/api/admin/commissions?from=2026-11-02&to=2026-11-02"),
      "admin",
      deps,
    )
  ).json();
  assert.equal(report.summary.commissions, 299.7);
  assert.equal(report.undatedLegacyServices, 1);
});

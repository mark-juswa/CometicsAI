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

test("commission is created at completion for every assigned service and payment never duplicates it", async () => {
  const appt = await service();
  await pay(appt, 500);
  assert.equal(
    Number(
      (await query("SELECT count(*) AS n FROM appointment_commissions"))[0].n,
    ),
    1,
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
  assert.deepEqual(report.daily, []);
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
  assert.equal(report.summary.commissions, 809.7);
  assert.equal(report.summary.companyServiceShare, 1889.3);
  assert.equal(report.sales.length, 3);
  assert.equal(report.payments.length, 2);
  assert.equal(
    report.staff.find((r: any) => r.stylistId === S).totalSales,
    1499,
  );
  assert.equal(
    report.staff.find((r: any) => r.stylistId === S2).commissions,
    360,
  );
  assert.equal(report.daily.length, 1);
  assert.equal(report.daily[0].commissions, 809.7);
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
  assert.equal(filtered.summary.commissions, 360);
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
test("sales and commissions use completion date while receipts keep payment date", async () => {
  const appt = await service(S, 1000, "2030-10-16T15:59:59Z");
  await pay(appt, 1000);
  await query(
    "UPDATE appointment_payments SET created_at='2030-10-16T16:00:00Z' WHERE appointment_id=$1",
    [appt],
  );
  for (const [date, sales, commission, receipts] of [
    ["2030-10-16", 1000, 300, 0],
    ["2030-10-17", 0, 0, 1000],
  ] as const) {
    const report = await (
      await commissionReportApi(
        request(`/api/admin/commissions?from=${date}&to=${date}`),
        "admin",
        deps,
      )
    ).json();
    assert.equal(report.summary.totalSales, sales);
    assert.equal(report.summary.commissions, commission);
    assert.equal(report.summary.collectedPayments, receipts);
    if (sales > 0) assert.equal(report.daily[0].commissions, commission);
    else {
      assert.deepEqual(report.daily, []);
      assert.equal(report.payments.length, 1);
    }
  }
});

test("admin and aesthetician earn 30% of every completed service on its completion date, regardless of payment", async () => {
  const first = await service(S, 298, "2026-12-01T04:00:00Z");
  const second = await service(S, 650, "2026-12-01T05:00:00Z");
  const third = await service(S, 298, "2026-12-03T04:00:00Z");
  await service(S, 750, "2026-12-09T04:00:00Z");
  const partial = await service(S, 400, "2026-12-09T05:00:00Z");
  await pay(first, 298);
  await pay(second, 650);
  await pay(third, 298);
  await pay(partial, 100);
  await query(
    "UPDATE appointment_payments SET created_at='2026-12-08T04:00:00Z' WHERE appointment_id=$1",
    [second],
  );
  let adminDaily;
  for (const scope of ["admin", "stylist"] as const) {
    actor = scope === "admin" ? A : S;
    const report = await (
      await commissionReportApi(
        request(
          `/api/${scope === "admin" ? "admin/commissions" : "stylist/earnings"}?from=2026-12-01&to=2026-12-09`,
        ),
        scope,
        deps,
      )
    ).json();
    const day = (date: string) =>
      report.daily.find((row: any) => row.date === date);
    assert.deepEqual(
      [day("2026-12-01").totalSales, day("2026-12-01").commissions],
      [948, 284.4],
    );
    assert.deepEqual(
      [day("2026-12-03").totalSales, day("2026-12-03").commissions],
      [298, 89.4],
    );
    assert.deepEqual(report.daily.map((row: any) => row.date), [
      "2026-12-01", "2026-12-03", "2026-12-09",
    ]);
    assert.equal(day("2026-12-08"), undefined);
    assert.deepEqual(
      [day("2026-12-09").totalSales, day("2026-12-09").commissions],
      [1150, 345],
    );
    assert.equal(report.summary.commissions, 718.8);
    assert.equal(report.summary.eligibleServiceSales, 2396);
    assert.equal(report.transactions.length, 5);
    for (const row of report.daily)
      assert.equal(row.commissions, Math.round(row.totalSales * 30) / 100);
    assert.equal(
      report.sales.find((row: any) => row.appointmentId === partial)
        .hasCommission,
      true,
    );
    assert.equal(
      report.transactions.find((row: any) => row.appointmentId === partial)
        .paymentStatus,
      "Partially paid",
    );
    if (scope === "admin") adminDaily = report.daily;
    else assert.deepEqual(report.daily, adminDaily);
  }
});

test("daily totals retain actual zero-price services and omit empty dates after filtering", async () => {
  await service(S, 0, "2026-12-01T04:00:00Z");
  await service(S2, 500, "2026-12-03T04:00:00Z");
  for (const scope of ["admin", "stylist"] as const) {
    actor = scope === "admin" ? A : S;
    const path = scope === "admin" ? "admin/commissions" : "stylist/earnings";
    const filter = scope === "admin" ? `&stylistId=${S}` : "";
    const report = await (await commissionReportApi(
      request(`/api/${path}?from=2026-12-01&to=2026-12-09${filter}`), scope, deps,
    )).json();
    assert.deepEqual(report.daily.map((row: any) => [row.date, row.completedServices, row.commissions]), [
      ["2026-12-01", 1, 0],
    ]);
    const empty = await (await commissionReportApi(
      request(`/api/${path}?from=2026-12-02&to=2026-12-09${filter}`), scope, deps,
    )).json();
    assert.deepEqual(empty.daily, []);
  }
});

test("price corrections recalculate 30% immediately without waiting for the outstanding receipt", async () => {
  const appt = await service(S, 1000);
  await pay(appt, 1000);
  const response = await appointmentPricingApi(
    request("/api/admin/appointment-pricing", "POST", {
      appointmentId: appt,
      originalAmount: 1500,
      discountAmount: 0,
      reason: "Corrected final price",
    }),
    deps,
  );
  assert.equal(response.status, 200);
  let report = await (
    await commissionReportApi(request("/api/admin/commissions"), "admin", deps)
  ).json();
  assert.equal(report.summary.commissions, 450);
  assert.equal(report.summary.outstandingBalance, 500);
  const before = await query(
    "SELECT * FROM appointment_commissions WHERE appointment_id=$1",
    [appt],
  );
  await pay(appt, 500);
  assert.deepEqual(
    await query(
      "SELECT * FROM appointment_commissions WHERE appointment_id=$1",
      [appt],
    ),
    before,
  );
});

test("incomplete, cancelled, unpriced and unassigned services do not create commission", async () => {
  await query("INSERT INTO stylist_specialties VALUES($1,'hair')", [S]);
  await query("SELECT beautycore_set_work($1,true,$2::jsonb)", [S, JSON.stringify(Array.from({length:7}, (_,day) => ({day,start:'00:00',end:'23:59'})))]);
  for (const [index, status] of ["pending", "confirmed", "cancelled", "no_show"].entries())
    await query(
      "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,total_price,status) VALUES($1,$2,'Not completed','hair','2030-10-17T02:00'::timestamp+make_interval(days=>$4),100,$3)",
      [C, S, status, index],
    );
  await query(
    "INSERT INTO appointments(client_id,service_name,service_type,appointment_date,total_price,status,completed_at) VALUES($1,'Unassigned','hair',clock_timestamp(),100,'completed',clock_timestamp())",
    [C],
  );
  await query(
    "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,completed_at) VALUES($1,$2,'Unpriced','hair',clock_timestamp(),'completed',clock_timestamp())",
    [C, S],
  );
  assert.equal(
    (await query("SELECT count(*)::int AS n FROM appointment_commissions"))[0]
      .n,
    0,
  );
});

test("completed-service upgrade corrects old history, preserves originals and receipts, and is repeatable", async () => {
  await db.exec(
    readFileSync("db/migrations/0023_service_commissions.sql", "utf8"),
  );
  const paid = await service(S, 650, "2026-12-01T04:00:00Z");
  await pay(paid, 650);
  await query(
    "UPDATE appointment_commissions SET earned_at='2026-12-08T05:00:00Z' WHERE appointment_id=$1",
    [paid],
  );
  await service(S, 400, "2026-12-09T04:00:00Z");
  await query(
    "INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,total_price,status) VALUES($1,$2,'Undated legacy','hair','2026-10-01',100,'completed')",
    [C, S],
  );
  const old = (
    await query(
      "SELECT to_jsonb(c) AS snapshot FROM appointment_commissions c WHERE appointment_id=$1",
      [paid],
    )
  )[0].snapshot;
  const appointmentsBefore = await query(
    "SELECT * FROM appointments ORDER BY id",
  );
  const receiptsBefore = await query(
    "SELECT * FROM appointment_payments ORDER BY id",
  );
  const migration = readFileSync(
    "db/migrations/0025_completed_service_commissions.sql",
    "utf8",
  );
  await db.exec(migration);
  const rows = await query(
    "SELECT * FROM appointment_commissions ORDER BY appointment_id",
  );
  assert.equal(rows.length, 2);
  assert.equal(
    new Date(
      String(rows.find((r) => r.appointment_id === paid)!.earned_at),
    ).toISOString(),
    "2026-12-01T04:00:00.000Z",
  );
  assert.deepEqual(
    (
      await query(
        "SELECT previous_snapshot FROM appointment_commission_rule_history WHERE appointment_id=$1",
        [paid],
      )
    )[0].previous_snapshot,
    old,
  );
  await db.exec(migration);
  assert.deepEqual(
    await query(
      "SELECT * FROM appointment_commissions ORDER BY appointment_id",
    ),
    rows,
  );
  assert.deepEqual(
    await query("SELECT * FROM appointments ORDER BY id"),
    appointmentsBefore,
  );
  assert.deepEqual(
    await query("SELECT * FROM appointment_payments ORDER BY id"),
    receiptsBefore,
  );
});

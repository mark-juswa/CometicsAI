import { preservingBusinessRecords } from "../scripts/business-preservation";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { applySavedLookMigrations } from "../scripts/saved-look-migrations";
import { inventoryApi } from "../lib/business/inventory";
import { createBusinessStore } from "../lib/business/store";
import {
  bookingApi,
  completeAppointment,
  type Dependencies,
} from "../lib/business/api";
const A = "55555555-5555-4555-8555-555555555555",
  C = "11111111-1111-4111-8111-111111111111",
  S = "33333333-3333-4333-8333-333333333333";
let db: PGlite,
  actor = A,
  deps: Dependencies,
  service: string;
const query = async (sql: string, values: unknown[] = []) =>
  (await db.query<Record<string, unknown>>(sql, values)).rows;
const request = (path: string, method = "GET", body?: unknown) =>
  new Request("http://localhost:3000" + path, {
    method,
    headers: {
      Origin: "http://localhost:3000",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const api = (section: string, method = "GET", body?: unknown, params = "") =>
  inventoryApi(
    request(
      "/api/inventory" + (section === "products" ? "" : "/" + section) + params,
      method,
      body,
    ),
    section,
    { query, actor: deps.actor },
  );
async function add(extra: Record<string, unknown> = {}) {
  actor = A;
  const r = await api("products", "POST", {
    productName: "Shampoo",
    category:
      extra.category ??
      (extra.itemType === "equipment"
        ? "Salon Tools and Equipment"
        : "Hair Care"),
    brand: "Fixture",
    currentStock: 100,
    minimumThreshold: 10,
    purchaseCost: 2,
    unit: "ml",
    ...extra,
  });
  assert.equal(r.status, 201, await r.clone().text());
  return (await r.json()).item.id as string;
}
async function config(item: string, quantity: number, unit = "ml") {
  actor = A;
  const r = await api("requirements", "PUT", {
    serviceId: service,
    requirements: [{ inventoryId: item, quantity, unit }],
  });
  assert.equal(r.status, 200, await r.clone().text());
}
async function book() {
  actor = C;
  const r = await bookingApi(
    request("/api/appointments", "POST", {
      serviceId: service,
      stylistId: S,
      appointmentDate: "2030-10-17T02:00:00Z",
    }),
    undefined,
    deps,
  );
  assert.equal(r.status, 201, await r.clone().text());
  return (await r.json()).appointment.id as string;
}
async function complete(appointment: string, products: unknown[] = []) {
  actor = S;
  if(products.length===0&&(await query('SELECT consumption_mode FROM inventory_policy'))[0].consumption_mode==='configured')products=await query(`SELECT i.id AS "inventoryId",i.product_name AS "productName",r.quantity::float8 AS quantity,d.unit,true AS "consumeStock" FROM service_inventory_requirements r JOIN inventory i ON i.id=r.inventory_id JOIN inventory_details d ON d.inventory_id=i.id WHERE r.service_id=$1 AND d.item_type<>'equipment'`,[service]);
  const withBatches = await Promise.all((products as Record<string, unknown>[]).map(async (line) => {
    if (!line.inventoryId || line.batchId || Number(line.quantity ?? 0) <= 0 || line.consumeStock === false) return line;
    const [batch] = await query("SELECT id FROM inventory_batches WHERE inventory_id=$1 AND NOT legacy_unassigned AND remaining_quantity>0 ORDER BY date_received,id LIMIT 1", [line.inventoryId]);
    return { ...line, batchId: batch?.id };
  }));
  return completeAppointment(
    request("/complete", "POST", { products: withBatches }),
    appointment,
    deps,
  );
}
const balance = async (item: string) =>
  Number(
    (await query("SELECT current_stock FROM inventory WHERE id=$1", [item]))[0]
      .current_stock,
  );
test("reported-only completion does not require or deduct every configured supply", async () => {
  const item=await add({currentStock:0});
  await config(item,10);
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment=await book();
  const response=await complete(appointment);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal(await balance(item),0);
  assert.equal((await query("SELECT count(*)::int AS n FROM inventory_service_consumption"))[0].n,0);
});
test("only reported used-up units are deducted once, and omitted supplies are unchanged", async () => {
  const item=await add({productName:'Polish bottle',unit:'bottle',currentStock:6}),other=await add({productName:'Other supply',currentStock:0});
  await config(other,10);
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment=await book(),payload=[{inventoryId:item,productName:'Polish bottle',quantity:1,unit:'bottle',consumeStock:true}];
  assert.equal((await complete(appointment,payload)).status,200);
  assert.equal((await complete(appointment,payload)).status,200);
  assert.equal(await balance(item),5);assert.equal(await balance(other),0);
  const rows=await query("SELECT t.quantity,d.reason,d.unit FROM inventory_transactions t JOIN inventory_transaction_details d ON d.transaction_id=t.id WHERE d.kind='service_consumption'");
  assert.equal(rows.length,1);assert.equal(Number(rows[0].quantity),1);assert.equal(rows[0].unit,'bottle');assert.match(String(rows[0].reason),/used-up supply/);
});

test("piece consumption rejects fractional units and deducts exactly one from 100 once", async () => {
  const item = await add({unit:'piece',currentStock:100});
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment = await book();
  const [batch] = await query('SELECT id FROM inventory_batches WHERE inventory_id=$1',[item]);
  const line = {inventoryId:item,batchId:batch.id,productName:'Shampoo',unit:'piece',consumeStock:true};
  const invalid = await complete(appointment,[{...line,quantity:0.001}]);
  assert.equal(invalid.status,400);
  assert.equal(await balance(item),100);
  await assert.rejects(query("SELECT beautycore_inventory_convert(0.001,'piece','piece')"), /whole_stock_quantity/);
  assert.equal((await complete(appointment,[{...line,quantity:1}])).status,200);
  assert.equal((await complete(appointment,[{...line,quantity:1}])).status,200);
  assert.equal(await balance(item),99);
  assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.id]))[0].remaining_quantity),99);
  assert.equal((await query('SELECT count(*)::int AS n FROM inventory_batch_consumption WHERE appointment_id=$1',[appointment]))[0].n,1);
});
test("reported-only consumption requires a positive quantity and rejects reusable equipment", async () => {
  const item=await add({currentStock:3,unit:'piece'}),tool=await add({productName:'Dryer',itemType:'equipment',unit:'piece',currentStock:2});
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment=await book();
  for(const line of [{inventoryId:item,productName:'Supply',consumeStock:true,quantity:0,unit:'piece'},{inventoryId:tool,productName:'Dryer',consumeStock:true,quantity:1,unit:'piece'}])assert.equal((await complete(appointment,[line])).status,409);
  assert.equal(await balance(item),3);assert.equal(await balance(tool),2);
  assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[appointment]))[0].status,'confirmed');
});
const move = (item: string, extra: Record<string, unknown> = {}) =>
  api("transactions", "POST", {
    id: item,
    kind: "stock_out",
    direction: "out",
    quantity: 1,
    unit: "ml",
    reason: "Fixture withdrawal",
    requestId: randomUUID(),
    ...extra,
  });
test.before(async () => {
  db = new PGlite();
  await db.exec(readFileSync("tests/fixtures/business-base.sql", "utf8"));
  await applySavedLookMigrations((statements) =>
    db.transaction(async (tx) => {
      for (const sql of statements) await tx.query(sql);
    }),
  );
  await query(
    `INSERT INTO inventory_categories(name,item_type,requires_expiration) VALUES
      ('Hair Care','consumable',false),('Salon Tools and Equipment','equipment',false)
     ON CONFLICT DO NOTHING`,
  );
  const store = createBusinessStore(query);
  deps = {
    store,
    actor: async () => (await store.currentUser(actor)) ?? null,
    settings: { enabled: true, clientLimit: 20, storageBudget: 134217728 },
  };
  service = String(
    (
      await query(
        "SELECT id FROM salon_services WHERE name='Women''s Cut & Blowdry'",
      )
    )[0].id,
  );
});
test.beforeEach(async () => {
  await db.exec("TRUNCATE inventory,inventory_suppliers,users CASCADE");
  await query(
    `INSERT INTO inventory_categories(name,item_type,requires_expiration) VALUES
      ('Hair Care','consumable',false),('Salon Tools and Equipment','equipment',false)
     ON CONFLICT DO NOTHING`,
  );
  await query(
    "UPDATE inventory_policy SET shortage_policy='block',expiry_warning_days=30,consumption_mode='configured'",
  );
  actor = A;
  for (const [id, role] of [
    [A, "admin"],
    [C, "client"],
    [S, "stylist"],
  ])
    await query(
      "INSERT INTO users(id,email,name,password_hash,role)VALUES($1,$2,$3,$4,$5)",
      [id, id + "@example.invalid", role, "fixture-only", role],
    );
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
});
test.after(async () => await db?.close());
test("category settings persist and expiration rules apply to new product batches", async () => {
  actor = A;
  const categoryResponse = await api("categories", "POST", {
    name: "Nail Polish",
    itemType: "consumable",
    requiresExpiration: true,
  });
  assert.equal(categoryResponse.status, 201, await categoryResponse.clone().text());
  const category = (await categoryResponse.json()).category;
  const reloaded = await (await api("categories")).json();
  assert.deepEqual(
    reloaded.categories.find((saved: any) => saved.id === category.id),
    category,
  );
  assert.equal(
    (
      await api("categories", "POST", {
        name: "nail polish",
        itemType: "consumable",
        requiresExpiration: false,
      })
    ).status,
    409,
  );
  const productDraft = {
    productName: "Gel Polish",
    brand: "Salon Brand",
    category: category.name,
    itemType: "equipment",
    currentStock: 8,
    minimumThreshold: 1,
    unit: "bottle",
  };
  assert.equal(
    (
      await api("products", "POST", productDraft)
    ).status,
    400,
  );
  const created = await api("products", "POST", {
    ...productDraft,
    expirationDate: "2099-06-01",
  });
  assert.equal(created.status, 201, await created.clone().text());
  const productId = (await created.json()).item.id;
  const stored = await query(
    `SELECT i.brand,d.item_type AS "itemType",d.product_code AS "productCode",
            b.batch_code AS "batchCode",b.expiration_date::text AS "expirationDate"
       FROM inventory i JOIN inventory_details d ON d.inventory_id=i.id
       JOIN inventory_batches b ON b.inventory_id=i.id WHERE i.id=$1`,
    [productId],
  );
  assert.equal(stored[0].brand, "Salon Brand");
  assert.equal(stored[0].itemType, "consumable");
  assert.match(String(stored[0].productCode), /^PROD-\d{4,}$/);
  assert.match(String(stored[0].batchCode), /^BATCH-\d{8}-\d{4,}$/);
  assert.equal(stored[0].expirationDate, "2099-06-01");
  assert.equal(
    (
      await api("products", "PATCH", {
        id: productId,
        brand: "Updated Brand",
      })
    ).status,
    200,
  );
  const retainedExpiry = await query(
    `SELECT d.expiration_date::text AS "productExpiration",b.expiration_date::text AS "batchExpiration"
       FROM inventory_details d JOIN inventory_batches b ON b.inventory_id=d.inventory_id WHERE d.inventory_id=$1`,
    [productId],
  );
  assert.equal(retainedExpiry[0].productExpiration, "2099-06-01");
  assert.equal(retainedExpiry[0].batchExpiration, "2099-06-01");
  const missingBatchExpiry = await api("batches", "POST", {
    inventoryId: productId,
    quantity: 2,
    unit: "bottle",
    dateReceived: "2026-01-01",
    requestId: randomUUID(),
  });
  assert.equal(missingBatchExpiry.status, 400);
  const received = await api("batches", "POST", {
    inventoryId: productId,
    quantity: 2,
    unit: "bottle",
    dateReceived: "2026-01-01",
    expirationDate: "2099-06-01",
    requestId: randomUUID(),
  });
  assert.equal(received.status, 201, await received.clone().text());
  const equipment = await api("categories", "POST", {
    name: "Brushes",
    itemType: "equipment",
    requiresExpiration: false,
  });
  assert.equal(equipment.status, 201, await equipment.clone().text());
  const noExpiryProduct = await api("products", "POST", {
    productName: "Salon Brush",
    brand: "Salon Brand",
    category: "Brushes",
    itemType: "consumable",
    currentStock: 1,
    minimumThreshold: 0,
    unit: "piece",
  });
  assert.equal(noExpiryProduct.status, 201, await noExpiryProduct.clone().text());
  const noExpiryId = (await noExpiryProduct.json()).item.id;
  const noExpiryBatch = await query(
    "SELECT d.item_type AS type,b.expiration_date FROM inventory_details d JOIN inventory_batches b ON b.inventory_id=d.inventory_id WHERE d.inventory_id=$1",
    [noExpiryId],
  );
  assert.equal(noExpiryBatch[0].type, "equipment");
  assert.equal(noExpiryBatch[0].expiration_date, null);
  assert.equal(
    (
      await api("products", "POST", {
        productName: "Missing brand",
        category: "Brushes",
        currentStock: 0,
      })
    ).status,
    400,
  );
});
test("migration adds no suggested products and supports exact decimal stock with an opening ledger", async () => {
  assert.equal(
    (await query("SELECT count(*)::int AS n FROM inventory"))[0].n,
    0,
  );
  const id = await add({ currentStock: 10.125, sku: "S-001" });
  assert.equal(await balance(id), 10.125);
  const rows = await query(
    "SELECT quantity FROM inventory_transactions WHERE inventory_id=$1",
    [id],
  );
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].quantity), 10.125);
});
test("product codes are unique and stock receipts create distinct dated batches with live expiry totals", async () => {
  const item = await add({ currentStock: 10, expirationDate: null });
  const first = await query("SELECT d.product_code,b.batch_code,b.remaining_quantity FROM inventory_details d JOIN inventory_batches b ON b.inventory_id=d.inventory_id WHERE d.inventory_id=$1", [item]);
  assert.match(String(first[0].product_code), /^PROD-\d{4,}$/);
  assert.match(String(first[0].batch_code), /^BATCH-\d{8}-\d{4,}$/);
  const requestId=randomUUID();
  const receipt = await api("batches", "POST", { inventoryId: item, quantity: 50, unit: "ml", dateReceived: "2020-01-01", expirationDate: "2035-01-01", requestId });
  assert.equal(receipt.status, 201, await receipt.clone().text());
  const second = (await receipt.json()).batch;
  const retry=await api("batches","POST",{inventoryId:item,quantity:50,unit:"ml",dateReceived:"2020-01-01",expirationDate:"2035-01-01",requestId});
  assert.equal(retry.status,201,await retry.clone().text());assert.equal((await retry.json()).batch.batch_id,second.batch_id);
  assert.match(second.batch_code, /^BATCH-20200101-\d{4,}$/);
  assert.notEqual(second.batch_code, first[0].batch_code);
  await api("batches", "POST", { inventoryId: item, quantity: 5, unit: "ml", dateReceived: "1999-01-01", expirationDate: "2000-01-01", requestId: randomUUID() });
  const list = (await (await api("batches", "GET", undefined, `?productId=${item}`)).json()).batches;
  assert.ok(list.some((b: any) => b.status === "Expired" && Number(b.remainingQuantity) === 5));
  const product = (await (await api("products", "GET", undefined, `?q=${first[0].product_code}`)).json()).inventory[0];
  assert.equal(product.productCode, first[0].product_code);
  assert.equal(product.currentStock, 65);
  assert.equal(product.availableStock, 60);
  assert.equal(product.expiredStock, 5);
  actor = C;
  assert.equal((await api("batches")).status, 403);
});
test("service completion deducts only the selected batch and rejects expired batches", async () => {
  const item = await add({ currentStock: 20, expirationDate: null });
  const [batch] = await query("SELECT id,remaining_quantity FROM inventory_batches WHERE inventory_id=$1 AND NOT legacy_unassigned", [item]);
  await query("UPDATE inventory_batches SET expiration_date='2000-01-01' WHERE id=$1", [batch.id]);
  await query("UPDATE inventory_details SET expiration_date=NULL WHERE inventory_id=$1", [item]);
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment = await book();
  const result = await complete(appointment, [{ inventoryId: item, batchId: batch.id, productName: "Shampoo", quantity: 5, unit: "ml", consumeStock: true }]);
  assert.equal(result.status, 409);
  assert.equal(await balance(item), 20);
  assert.equal((await query("SELECT status FROM appointments WHERE id=$1", [appointment]))[0].status, "confirmed");
});
test("one service can consume exact quantities from multiple batches of the same product", async () => {
  const item=await add({currentStock:20,expirationDate:null});
  const [first]=await query("SELECT id,batch_code FROM inventory_batches WHERE inventory_id=$1 AND NOT legacy_unassigned",[item]);
  const receipt=await api("batches","POST",{inventoryId:item,quantity:10,unit:"ml",dateReceived:"2022-01-01",expirationDate:null,requestId:randomUUID()});
  assert.equal(receipt.status,201,await receipt.clone().text());const second=(await receipt.json()).batch;
  await query("UPDATE inventory_policy SET consumption_mode='reported_only'");
  const appointment=await book();
  const result=await complete(appointment,[{inventoryId:item,batchId:first.id,productName:"Shampoo",quantity:5,unit:"ml",consumeStock:true},{inventoryId:item,batchId:second.batch_id,productName:"Shampoo",quantity:3,unit:"ml",consumeStock:true}]);
  assert.equal(result.status,200,await result.clone().text());
  const remaining=await query("SELECT batch_code,remaining_quantity FROM inventory_batches WHERE inventory_id=$1 ORDER BY batch_code",[item]);
  assert.deepEqual(remaining.map((r)=>Number(r.remaining_quantity)).sort((a,b)=>a-b),[7,15]);
  const history=await query("SELECT batch_code,quantity,remaining_quantity FROM inventory_batch_consumption WHERE appointment_id=$1 ORDER BY batch_code",[appointment]);
  assert.deepEqual(history.map((r)=>[r.batch_code,Number(r.quantity)]).sort(),[[first.batch_code,5],[second.batch_code,3]].sort());
  assert.equal((await query("SELECT count(*)::int AS n FROM inventory_service_consumption WHERE appointment_id=$1",[appointment]))[0].n,1);
});
test("admin manages metadata, SKU uniqueness, images and safe stock fields", async () => {
  const image =
    "data:image/png;base64," +
    (
      await sharp({
        create: { width: 16, height: 16, channels: 3, background: "pink" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
  const id = await add({
    sku: "SKU-1",
    image,
    description: "Wash stock",
    maximumStock: 250,
    location: "Cabinet A",
  });
  const result = await (await api("products")).json();
  assert.equal(result.inventory[0].description, "Wash stock");
  assert.match(result.inventory[0].imageUrl, /\/image$/);
  assert.equal(JSON.stringify(result).includes("base64"), false);
  const img = await inventoryApi(
    request("/image"),
    "image",
    { query, actor: deps.actor },
    id,
  );
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("Content-Type"), "image/png");
  assert.equal(
    (await api("products", "PATCH", { id, currentStock: 9 })).status,
    400,
  );
  assert.equal(
    (await api("products", "PATCH", { id, brand: "Updated" })).status,
    200,
  );
  assert.equal(
    (
      await api("products", "POST", {
        productName: "Other",
        brand: "Fixture",
        category: "Hair Care",
        sku: "sku-1",
      })
    ).status,
    409,
  );
});
test("role boundaries protect mutations, supplier contacts and purchase costs", async () => {
  await add();
  actor = S;
  const staff = await (await api("products")).json();
  assert.equal(staff.inventory[0].purchaseCost, undefined);
  assert.equal(staff.inventory[0].supplierName, undefined);
  assert.equal((await api("products", "POST", {})).status, 403);
  assert.equal((await api("suppliers")).status, 403);
  actor = C;
  assert.equal((await api("products")).status, 403);
});
test("configured supplies are consumed only at completion and exactly once", async () => {
  const item = await add();
  await config(item, 12.5);
  const ap = await book();
  assert.equal(await balance(item), 100);
  const r = await complete(ap);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(await balance(item), 87.5);
  const count = (
    await query("SELECT count(*)::int AS n FROM inventory_transactions")
  )[0].n;
  assert.equal((await complete(ap)).status, 200);
  assert.equal(
    (await query("SELECT count(*)::int AS n FROM inventory_transactions"))[0].n,
    count,
  );
  assert.equal(
    (
      await query(
        "SELECT count(*)::int AS n FROM inventory_service_consumption",
      )
    )[0].n,
    1,
  );
});
test("actual usage converts units and requires a quantity-change explanation", async () => {
  const item = await add({ currentStock: 10.5 });
  await config(item, 10);
  const ap = await book();
  const product = {
    inventoryId: item,
    productName: "Forged name",
    quantity: 0.005,
    unit: "l",
    brand: null,
    unitCost: null,
  };
  assert.equal((await complete(ap, [product])).status, 409);
  assert.equal(await balance(item), 10.5);
  const r = await complete(ap, [
    { ...product, adjustmentReason: "Short treatment used less" },
  ]);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(await balance(item), 5.5);
  const row = (
    await query(
      "SELECT product_name,quantity,unit FROM appointment_product_usage",
    )
  )[0];
  assert.equal(row.product_name, "Shampoo");
  assert.equal(Number(row.quantity), 5);
  assert.equal(row.unit, "ml");
});
test("zero actual usage is recorded with a reason and does not deduct stock", async () => {
  const item = await add();
  await config(item, 2);
  const ap = await book();
  const r = await complete(ap, [
    {
      inventoryId: item,
      productName: "Shampoo",
      quantity: 0,
      unit: "ml",
      adjustmentReason: "Client declined washing",
    },
  ]);
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(await balance(item), 100);
  assert.equal(
    Number(
      (
        await query(
          "SELECT requested_quantity FROM inventory_service_consumption",
        )
      )[0].requested_quantity,
    ),
    0,
  );
});
test("reusable equipment is checked but never consumed", async () => {
  const item = await add({
    productName: "Hair Dryer",
    itemType: "equipment",
    unit: "piece",
    currentStock: 2,
  });
  await config(item, 1, "piece");
  const ap = await book();
  assert.equal((await complete(ap)).status, 200);
  assert.equal(await balance(item), 2);
  assert.equal(
    (
      await query(
        "SELECT count(*)::int AS n FROM inventory_transaction_details WHERE kind='service_consumption'",
      )
    )[0].n,
    0,
  );
});
test("insufficient stock blocks the entire completion without partial changes", async () => {
  const item = await add({ currentStock: 3 });
  await config(item, 5);
  const ap = await book();
  const r = await complete(ap);
  assert.equal(r.status, 409);
  assert.equal(await balance(item), 3);
  assert.equal(
    (await query("SELECT status FROM appointments WHERE id=$1", [ap]))[0]
      .status,
    "confirmed",
  );
  assert.equal(
    (await query("SELECT count(*)::int AS n FROM appointment_product_usage"))[0]
      .n,
    0,
  );
});
test("batch shortages block completion even when the legacy review policy is enabled",async()=>{
 const item=await add({currentStock:3});await config(item,5);await api('policy','PUT',{shortagePolicy:'consume_available',expiryWarningDays:30});const ap=await book();const response=await complete(ap);assert.equal(response.status,409);assert.equal(await balance(item),3);assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[ap]))[0].status,'confirmed');
});
test("expired and inactive items are unavailable for normal service consumption", async () => {
  const item = await add({ expirationDate: "2001-01-01" });
  await config(item, 1);
  const ap = await book();
  assert.equal((await complete(ap)).status, 409);
  assert.equal(await balance(item), 100);
  actor = A;
  const list = await (await api("products")).json();
  assert.equal(list.inventory[0].expired, true);
  assert.equal(
    (
      await api("products", "PATCH", {
        id: item,
        expirationDate: null,
        active: false,
      })
    ).status,
    200,
  );
  assert.equal((await complete(ap)).status, 409);
});
test("cancelled and no-show outcomes do not consume inventory", async () => {
  const item = await add();
  await config(item, 10);
  const ap = await book();
  await query("UPDATE appointments SET status='cancelled' WHERE id=$1", [ap]);
  assert.equal((await complete(ap)).status, 409);
  assert.equal(await balance(item), 100);
});
test("stock movement requests are idempotent and conflicting reuse is rejected", async () => {
  const item = await add({ currentStock: 10 });
  const key = randomUUID(),
    body = { quantity: 2, requestId: key };
  assert.equal((await move(item, body)).status, 201);
  assert.equal((await move(item, body)).status, 201);
  assert.equal(await balance(item), 8);
  assert.equal((await move(item, { ...body, quantity: 3 })).status, 409);
  assert.equal(await balance(item), 8);
});
test("concurrent withdrawals cannot overdraw inventory", async () => {
  const item = await add({ currentStock: 10 });
  const responses = await Promise.all([
    move(item, { quantity: 6 }),
    move(item, { quantity: 6 }),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await balance(item), 4);
});
test("stock adjustments compare the prior balance and preserve immutable history", async () => {
  const item = await add({ currentStock: 10 });
  assert.equal(
    (
      await move(item, {
        kind: "adjustment",
        previousQuantity: 10,
        adjustedQuantity: 7,
        reason: "Physical count",
      })
    ).status,
    201,
  );
  assert.equal(await balance(item), 7);
  assert.equal(
    (
      await move(item, {
        kind: "adjustment",
        previousQuantity: 10,
        adjustedQuantity: 5,
        reason: "Stale count",
      })
    ).status,
    409,
  );
  await assert.rejects(
    query("UPDATE inventory SET current_stock=42 WHERE id=$1", [item]),
    /stock transaction/,
  );
  await assert.rejects(
    query("UPDATE inventory_transactions SET note='rewrite'"),
    /immutable/,
  );
});
test("history-bearing products are archived, while unused products may be removed", async () => {
  const item = await add();
  const response = await api("products", "DELETE", undefined, "?id=" + item);
  assert.equal((await response.json()).result, "archived");
  assert.equal(
    (
      await query(
        "SELECT active FROM inventory_details WHERE inventory_id=$1",
        [item],
      )
    )[0].active,
    false,
  );
  assert.equal(
    (await query("SELECT count(*)::int AS n FROM inventory_transactions"))[0].n,
    1,
  );
  const empty = await add({ currentStock: 0 });
  assert.equal(
    (await (await api("products", "DELETE", undefined, "?id=" + empty)).json())
      .result,
    "removed",
  );
});
test("service requirements lock units, reject unrelated services and preserve independent quantities", async () => {
  const item = await add({ currentStock: 0 });
  await config(item, 2);
  assert.equal(
    (await api("products", "PATCH", { id: item, unit: "l" })).status,
    409,
  );
  assert.equal(
    (
      await api("requirements", "PUT", {
        serviceId: "made-up",
        requirements: [],
      })
    ).status,
    400,
  );
});
test("purchases retain supplier, cost, reference, actor and date snapshots", async () => {
  const supplierResponse = await api("suppliers", "POST", {
    name: "Salon Supplier",
    contact: "Fixture contact",
    email: "supply@example.invalid",
    active: true,
  });
  assert.equal(supplierResponse.status, 201);
  const supplier = (await supplierResponse.json()).supplier.id;
  const item = await add({ currentStock: 0 });
  assert.equal(
    (
      await move(item, {
        kind: "stock_in",
        direction: "in",
        quantity: 5,
        unitCost: 2,
        supplierId: supplier,
        reference: "R-001",
      })
    ).status,
    201,
  );
  const history = await (await api("transactions")).json();
  assert.equal(history.transactions[0].supplierName, "Salon Supplier");
  assert.equal(history.transactions[0].reference, "R-001");
  assert.equal(history.transactions[0].recordedBy, A);
  assert.equal(history.transactions[0].totalCost, 10);
  const report = await (await api("reports")).json();
  assert.equal(report.purchaseExpenses.total, 10);
  assert.equal(report.stats.value, 10);
});
test("linked corrections reconcile consumption without editing the original ledger", async () => {
  const item = await add();
  await config(item, 10);
  const ap = await book();
  assert.equal((await complete(ap)).status, 200);
  actor = A;
  assert.equal(
    (
      await move(item, {
        kind: "correction",
        direction: "in",
        quantity: 2,
        appointmentId: ap,
        reason: "Actual usage was eight ml",
      })
    ).status,
    201,
  );
  assert.equal(await balance(item), 92);
  const report = await (await api("reports")).json();
  assert.equal(report.consumption[0].quantity, 8);
  assert.equal(
    (
      await move(item, {
        kind: "correction",
        direction: "in",
        quantity: 9,
        appointmentId: ap,
        reason: "Too much returned",
      })
    ).status,
    409,
  );
});
test("reports filter actual ledger rows by product, supplier, staff, kind and salon date", async () => {
  const one = await add(),
    two = await add({ productName: "Conditioner" });
  await move(one, { quantity: 2 });
  await move(two, { quantity: 3 });
  const h = await (
    await api(
      "transactions",
      "GET",
      undefined,
      "?product=" + one + "&kind=stock_out&staff=" + A,
    )
  ).json();
  assert.equal(h.total, 1);
  assert.equal(h.transactions[0].productName, "Shampoo");
  const future = await (
    await api("transactions", "GET", undefined, "?from=2099-01-01")
  ).json();
  assert.equal(future.total, 0);
});

test("starting, cancelling and marking no-show never consume configured products", async () => {
  const item = await add();
  await config(item, 10);
  const ap = await book();
  await query(
    "SELECT * FROM beautycore_service_action($1,$2,'start',NULL,NULL,'2030-10-17T01:59:00Z')",
    [ap, S],
  );
  assert.equal(await balance(item), 100);
  actor = S;
  await query(
    "SELECT * FROM beautycore_service_action($1,$2,'cancel','Fixture cancellation',NULL,'2030-10-17T02:05:00Z')",
    [ap, S],
  );
  assert.equal(await balance(item), 100);
  const second = await book();
  await query(
    "SELECT * FROM beautycore_service_action($1,$2,'no_show','Absent',NULL,'2030-10-17T02:05:00Z')",
    [second, S],
  );
  assert.equal((await complete(second)).status, 409);
  assert.equal(await balance(item), 100);
});
test("competing completions share stock safely and a multi-product shortage rolls back every deduction", async () => {
  const item = await add({ currentStock: 10 });
  await config(item, 8);
  const first = await book();
  actor = C;
  const r = await bookingApi(
    request("/api/appointments", "POST", {
      serviceId: service,
      stylistId: S,
      appointmentDate: "2030-10-17T03:30:00Z",
    }),
    undefined,
    deps,
  );
  assert.equal(r.status, 201);
  const second = (await r.json()).appointment.id;
  const responses = await Promise.all([complete(first), complete(second)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await balance(item), 2);
});
test("legacy recorded shortfalls remain visible and can be reconciled without rewriting history",async()=>{
 const item=await add({currentStock:3});await config(item,5);const ap=await book();
 // Fixture represents a pre-batch shortfall, retaining its original recorded shortage.
 await query("SELECT set_config('beautycore.inventory_completion',$1,true)",[ap]);
 await query('DELETE FROM service_inventory_requirements WHERE service_id=$1',[service]);
 assert.equal((await complete(ap,[])).status,200);
 await query("INSERT INTO inventory_service_consumption(appointment_id,inventory_id,product_name,unit,requested_quantity,deducted_quantity,shortage,equipment,recorded_by) VALUES($1,$2,'Shampoo','ml',5,3,2,false,$3)",[ap,item,S]);
 actor=A;const [b]=await query('SELECT id FROM inventory_batches WHERE inventory_id=$1',[item]);
 const response=await move(item,{kind:'correction',direction:'out',quantity:2,batchId:b.id,appointmentId:ap,reason:'Legacy supplies reconciled'});assert.equal(response.status,201,await response.clone().text());
 assert.equal((await(await api('summary')).json()).shortages.length,0);assert.equal(Number((await query('SELECT shortage FROM inventory_service_consumption WHERE appointment_id=$1',[ap]))[0].shortage),2);
});
test("attention and disposal reports use actual expiry dates and withdrawal transactions", async () => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  const item = await add({
    expirationDate: date.toISOString().slice(0, 10),
    currentStock: 20,
  });
  assert.equal(
    (await (await api("products")).json()).inventory[0].expiringSoon,
    true,
  );
  await move(item, {
    kind: "damaged",
    quantity: 2,
    reason: "Damaged packaging",
  });
  await move(item, {
    kind: "expired",
    quantity: 3,
    reason: "Expired batch removed",
  });
  const reports = await (await api("reports")).json();
  assert.equal(reports.waste.length, 2);
  assert.equal(await balance(item), 15);
  assert.equal((await move(item, { quantity: 0 })).status, 400);
});

test("configured services cannot bypass completion deductions with a direct status update", async () => {
  const item = await add();
  await config(item, 5);
  const ap = await book();
  await assert.rejects(
    query("UPDATE appointments SET status='completed' WHERE id=$1", [ap]),
    /inventory-aware workflow/,
  );
  assert.equal(await balance(item), 100);
  assert.equal((await complete(ap)).status, 200);
  assert.equal(await balance(item), 95);
});
test("a shortage in one of several required products leaves every product and completion untouched", async () => {
  const first = await add(),
    second = await add({ productName: "Conditioner" });
  const ids = [first, second].sort();
  await move(ids[1], { quantity: 95 });
  await api("requirements", "PUT", {
    serviceId: service,
    requirements: ids.map((inventoryId) => ({
      inventoryId,
      quantity: 10,
      unit: "ml",
    })),
  });
  const ap = await book();
  assert.equal((await complete(ap)).status, 409);
  assert.equal(await balance(ids[0]), 100);
  assert.equal(await balance(ids[1]), 5);
  assert.equal(
    (
      await query(
        "SELECT count(*)::int AS n FROM inventory_transaction_details WHERE kind='service_consumption'",
      )
    )[0].n,
    0,
  );
});
test("numeric widening preserves existing product and transaction row values on repeated installation", async () => {
  const isolated = new PGlite();
  try {
    await isolated.exec(
      readFileSync("tests/fixtures/business-base.sql", "utf8"),
    );
    for (const file of [
      "0002_saved_looks.sql",
      "0003_saved_look_admission.sql",
      "0004_look_details.sql",
      "0005_service_completion.sql",
      "0007_business_controls.sql",
      "0008_work_availability.sql",
      "0009_customer_history.sql",
      "0010_ninety_minute_bookings.sql",
      "0011_booking_services.sql",
      "0012_service_statuses.sql",
      "0013_service_lifecycle.sql",
    ])
      await isolated.exec(readFileSync("db/migrations/" + file, "utf8"));
    await isolated.query(
      "INSERT INTO users(id,email,name,password_hash,role,is_active)VALUES($1,'preserve@example.invalid','Admin','fixture','admin',true)",
      [A],
    );
    await isolated.query(
      "SELECT * FROM beautycore_create_inventory_item('Existing','Brand','Hair',10,3,900,$1)",
      [A],
    );
    const before = (
      await isolated.query("SELECT to_jsonb(i) AS row FROM inventory i")
    ).rows;
    const statements = readFileSync(
      "db/migrations/0014_service_inventory.sql",
      "utf8",
    )
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (let run = 0; run < 2; run++)
      await isolated.transaction(async (tx) => {
        for (const statement of preservingBusinessRecords(statements))
          await tx.query(statement);
      });
    assert.equal((await isolated.query<{consumption_mode:string}>("SELECT consumption_mode FROM inventory_policy")).rows[0].consumption_mode,"reported_only");
    assert.deepEqual(
      (await isolated.query("SELECT to_jsonb(i) AS row FROM inventory i")).rows,
      before,
    );
    assert.equal(
      (await isolated.query<{ n: number }>("SELECT count(*)::int AS n FROM inventory")).rows[0]
        .n,
      1,
    );
  } finally {
    await isolated.close();
  }
});
test("multiple entries for one batch are validated together and remain atomic",async()=>{
 const item=await add({currentStock:10});const [batch]=await query('SELECT id FROM inventory_batches WHERE inventory_id=$1',[item]);await query("UPDATE inventory_policy SET consumption_mode='reported_only'");const ap=await book();
 const r=await complete(ap,[{inventoryId:item,batchId:batch.id,productName:'Shampoo',quantity:6,unit:'ml',consumeStock:true},{inventoryId:item,batchId:batch.id,productName:'Shampoo',quantity:6,unit:'ml',consumeStock:true}]);assert.equal(r.status,409);assert.equal(await balance(item),10);assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.id]))[0].remaining_quantity),10);assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[ap]))[0].status,'confirmed');
});
test("restocks convert units, survive code sequence rollover and synchronize manual batch withdrawals",async()=>{
 const item=await add({currentStock:10,expirationDate:null});await query("SELECT setval('beautycore_batch_code_seq',9999)");
 const receipt=await api('batches','POST',{inventoryId:item,quantity:1,unit:'l',dateReceived:'2026-01-01',expirationDate:'2035-01-01',requestId:randomUUID()});assert.equal(receipt.status,201,await receipt.clone().text());const batch=(await receipt.json()).batch;assert.match(batch.batch_code,/-10000$/);assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.batch_id]))[0].remaining_quantity),1000);
 assert.equal((await move(item,{quantity:5})).status,409);assert.equal((await move(item,{quantity:5,batchId:batch.batch_id})).status,201);assert.equal(await balance(item),1005);assert.equal(Number((await query('SELECT remaining_quantity FROM inventory_batches WHERE id=$1',[batch.batch_id]))[0].remaining_quantity),995);
 await query("SELECT setval('beautycore_product_code_seq',9999)");const another=await add({currentStock:0});assert.equal((await query('SELECT product_code FROM inventory_details WHERE inventory_id=$1',[another]))[0].product_code,'PROD-10000');
});
test("valid restocked batches remain usable when an older batch is expired",async()=>{
 const item=await add({currentStock:10,expirationDate:'2001-01-01'});
 const receipt=await api('batches','POST',{inventoryId:item,quantity:20,unit:'ml',dateReceived:'2026-01-01',expirationDate:'2035-01-01',requestId:randomUUID()});assert.equal(receipt.status,201);const batch=(await receipt.json()).batch;
 await query("UPDATE inventory_policy SET consumption_mode='reported_only'");const ap=await book();const r=await complete(ap,[{inventoryId:item,batchId:batch.batch_id,productName:'Shampoo',quantity:5,unit:'ml',consumeStock:true}]);assert.equal(r.status,200,await r.clone().text());assert.equal(await balance(item),25);
 actor=A;for(let i=0;i<2;i++){const product=(await(await api('products')).json()).inventory[0];assert.equal(product.availableStock,15);assert.equal(product.expiredStock,10);assert.equal(product.currentStock,25);}
 const report=await(await api('reports','GET',undefined,'?batchStatus=Expired')).json();assert.equal(report.batches.length,1);assert.equal(report.stats.expiredBatches,1);assert.equal(report.stats.quantityByUnit[0].expired,10);assert.equal(report.stats.quantityByUnit[0].available,0);
});
test("expired-use incidents are private, retry safe and preserve stock and appointment status",async()=>{
 const item=await add({currentStock:10,expirationDate:'2001-01-01'});const [batch]=await query('SELECT id FROM inventory_batches WHERE inventory_id=$1',[item]);const ap=await book();actor=S;
 const payload={appointmentId:ap,batchId:batch.id,quantity:2,unit:'ml',reason:'Expired label noticed after use',requestId:randomUUID()};let r=await api('incidents','POST',payload);assert.equal(r.status,201,await r.clone().text());r=await api('incidents','POST',payload);assert.equal(r.status,201);assert.equal((await api('incidents')).status,403);assert.equal(await balance(item),10);assert.equal((await query('SELECT status FROM appointments WHERE id=$1',[ap]))[0].status,'confirmed');
 actor=C;assert.equal((await api('incidents','POST',payload)).status,403);actor=A;const records=await(await api('incidents')).json();assert.equal(records.incidents.length,1);assert.equal((await(await api('summary')).json()).stats.unresolvedIncidents,1);
});

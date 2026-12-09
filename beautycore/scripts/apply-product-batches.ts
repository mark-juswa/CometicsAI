/** Add product codes and stock batch records without inventing legacy dates. */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";
import { preservingBusinessRecords } from "./business-preservation";

config({ path: ".env.local", quiet: true });
try {
  const explicitApply = process.argv.includes("--apply");
  const renderBuild = process.argv.includes("--render-build");
  if (renderBuild && process.env.RENDER !== "true") {
    console.log("Skipping business migration outside Render build.");
    process.exit(0);
  }
  if ((!explicitApply && !renderBuild) || !process.env.DATABASE_URL)
    throw new Error("Explicit apply and database configuration required.");
  const sql = neon(process.env.DATABASE_URL);
  const statements = ["0022_product_batch_codes.sql", "0026_whole_stock_units.sql"].flatMap(name => readFileSync(
    new URL("../db/migrations/" + name, import.meta.url), "utf8",
  )
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean));
  const result = await sql.transaction(
    preservingBusinessRecords(
      statements,
      [
        "inventory_details",
        "inventory_suppliers",
        "inventory_policy",
        "inventory_transaction_details",
        "inventory_service_consumption",
        "service_inventory_requirements",
        "appointment_payments",
        "appointment_lifecycle_policy",
        "appointment_service_tracking",
        "appointment_activity",
      ],
      {
        columns: {
          inventory_details: ["product_code"],
          inventory_transaction_details: ["batch_id"],
        },
        rows: { inventory_details: "inventory_id" },
      },
    ).map((statement) => sql.query(statement)),
  );
  console.log(
    JSON.stringify({
      applied: true,
      existingBusinessRecordsPreserved: true,
      preservedRecordCounts: result.at(-1),
      legacyStock:
        "Retained without guessed batch codes, received dates, or expiration dates",
    }),
  );
} catch (error) {
  const e = error as { code?: string; message?: string };
  console.error(
    JSON.stringify({
      code: e.code,
      message: e.message?.replace(/postgres(?:ql)?:\/\/[^\s]+/g, "[redacted]"),
    }),
  );
  console.error(
    "Product and batch migration failed; the transaction was rolled back.",
  );
  process.exitCode = 1;
}

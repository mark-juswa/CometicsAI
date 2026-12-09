/** Add durable inventory category settings while preserving all stock history. */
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
  const statements = readFileSync(
    new URL("../db/migrations/0024_inventory_categories.sql", import.meta.url),
    "utf8",
  )
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
  const result = await sql.transaction(
    preservingBusinessRecords(statements, [
      "inventory_details",
      "inventory_suppliers",
      "inventory_policy",
      "inventory_transaction_details",
      "inventory_service_consumption",
      "inventory_batches",
      "inventory_batch_consumption",
      "inventory_batch_incidents",
      "service_inventory_requirements",
    ]).map((statement) => sql.query(statement)),
  );
  console.log(
    JSON.stringify({
      applied: true,
      existingBusinessRecordsPreserved: true,
      preservedRecordCounts: result.at(-1),
      historicalStockOrExpiryChanged: false,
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
    "Inventory category migration failed; the database transaction was rolled back.",
  );
  process.exitCode = 1;
}

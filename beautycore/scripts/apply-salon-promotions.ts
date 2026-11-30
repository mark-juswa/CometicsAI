/** Explicit additive install for salon promotions. Existing business rows are untouched. */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

try {
  if (!process.argv.includes("--apply") || !process.env.DATABASE_URL) {
    throw new Error("Explicit apply and database configuration required.");
  }
  const sql = neon(process.env.DATABASE_URL);
  const statements = readFileSync(
    new URL("../db/migrations/0015_salon_promotions.sql", import.meta.url),
    "utf8",
  )
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
  await sql.transaction(statements.map((statement) => sql.query(statement)));
  console.log(JSON.stringify({ applied: true, existingSalonServicesPreserved: true }));
} catch (error) {
  const cause = error as { code?: string; message?: string };
  console.error(JSON.stringify({ code: cause.code, message: cause.message }));
  console.error("Salon promotions migration failed; the transaction was rolled back.");
  process.exitCode = 1;
}

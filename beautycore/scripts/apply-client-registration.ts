/** Additive client registration fields. Existing client rows are preserved. */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

try {
  const explicitApply = process.argv.includes("--apply");
  const renderBuild = process.argv.includes("--render-build");
  if (renderBuild && process.env.RENDER !== "true") {
    console.log("Skipping client registration migration outside Render build.");
    process.exit(0);
  }
  if ((!explicitApply && !renderBuild) || !process.env.DATABASE_URL)
    throw new Error("Explicit apply and database configuration required.");

  const sql = neon(process.env.DATABASE_URL);
  const statement = readFileSync(
    new URL("../db/migrations/0016_client_registration_sms.sql", import.meta.url), "utf8",
  ).trim();
  await sql.query(statement);
  console.log(JSON.stringify({ applied: true, existingClientProfilesPreserved: true }));
} catch (error) {
  const cause = error as { code?: string; message?: string };
  console.error(JSON.stringify({ code: cause.code, message: cause.message }));
  process.exitCode = 1;
}

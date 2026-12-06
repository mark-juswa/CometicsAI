import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { applySavedLookMigrations } from "../scripts/saved-look-migrations";
import { preservingBusinessRecords } from "../scripts/business-preservation";

async function fixture() {
  const pg = new PGlite();
  await pg.exec(readFileSync("tests/fixtures/business-base.sql", "utf8"));
  await pg.exec(`INSERT INTO users(id,email,name,password_hash) VALUES('11111111-1111-4111-8111-111111111111','release@example.invalid','Release fixture','not-a-login');
    INSERT INTO ai_generations(client_id,style_type,source_image_url,prompt_text,generated_image_url) VALUES('11111111-1111-4111-8111-111111111111','hair','fixture-source','fixture-prompt','fixture-result');`);
  return pg;
}

test("release runner uses single-statement queries, commits enum before use and preserves legacy rows on repeat", async () => {
  const pg = await fixture();
  try {
    // The HTTP query protocol rejects a whole multi-command file.
    await assert.rejects(
      pg.query(readFileSync("db/migrations/0002_saved_looks.sql", "utf8")),
    );
    const transaction = (statements: string[]) =>
      pg.transaction(async (tx) => {
        for (const statement of statements) await tx.query(statement);
      });
    await applySavedLookMigrations(transaction);
    const result = await pg.query<{ outcome: string }>(
      `SELECT * FROM beautycore_save_look('11111111-1111-4111-8111-111111111111','makeup','natural','Natural','fixture-preview',repeat('a',64),1,'manual',20,134217728)`,
    );
    assert.equal(result.rows[0].outcome, "created");
    await applySavedLookMigrations(transaction);
    const legacy = await pg.query(
      `SELECT source_image_url,prompt_text,generated_image_url,source_kind,result_hash FROM ai_generations WHERE style_type='hair'`,
    );
    assert.deepEqual(legacy.rows, [
      {
        source_image_url: "fixture-source",
        prompt_text: "fixture-prompt",
        generated_image_url: "fixture-result",
        source_kind: "legacy",
        result_hash: null,
      },
    ]);
    assert.equal(
      (
        await pg.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM ai_generations",
        )
      ).rows[0].n,
      2,
    );
  } finally {
    await pg.close();
  }
});

test("a failed schema batch rolls back completely and does not run the next migration", async () => {
  const pg = await fixture();
  try {
    let transactions = 0;
    await assert.rejects(
      applySavedLookMigrations((statements) =>
        pg.transaction(async (tx) => {
          transactions++;
          for (const statement of statements) await tx.query(statement);
          await tx.query("SELECT missing_release_fixture_column");
        }),
      ),
    );
    assert.equal(transactions, 1);
    const result = await pg.query(
      `SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_name='ai_generations' AND column_name='saved_at') AS added,EXISTS(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid WHERE t.typname='style_type' AND e.enumlabel='makeup') AS makeup`,
    );
    assert.deepEqual(result.rows, [{ added: false, makeup: false }]);
    assert.equal(
      (
        await pg.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM ai_generations",
        )
      ).rows[0].n,
      1,
    );
  } finally {
    await pg.close();
  }
});

test("additional upgrade guard preserves records and rolls back an accidental record change", async () => {
  const pg = await fixture();
  try {
    const tx = (statements: string[]) =>
      pg.transaction(async (transaction) => {
        const result = [];
        for (const sql of statements) result.push(await transaction.query(sql));
        return result;
      });
    await applySavedLookMigrations(tx);
    const before = (
      await pg.query(
        "SELECT id,name,email,password_hash FROM users ORDER BY id",
      )
    ).rows;
    await assert.rejects(
      tx(
        preservingBusinessRecords([
          "UPDATE users SET name='Accidental update'",
        ]),
      ),
    );
    assert.deepEqual(
      (
        await pg.query(
          "SELECT id,name,email,password_hash FROM users ORDER BY id",
        )
      ).rows,
      before,
    );
    await applySavedLookMigrations(
      (statements) => tx(preservingBusinessRecords(statements)),
      true,
    );
    assert.deepEqual(
      (
        await pg.query(
          "SELECT id,name,email,password_hash FROM users ORDER BY id",
        )
      ).rows,
      before,
    );
  } finally {
    await pg.close();
  }
});

test("batch schema upgrade preserves original populated records while adding permanent product codes", async () => {
  const pg = await fixture();
  try {
    let paused = false;
    await applySavedLookMigrations((statements) => {
      if (
        statements.some((s) => s.includes("beautycore_inventory_sequence_code"))
      )
        paused = true;
      return paused
        ? Promise.resolve()
        : pg.transaction(async (tx) => {
            for (const s of statements) await tx.query(s);
          });
    });
    const actor = "55555555-5555-4555-8555-555555555555";
    await pg.query(
      "INSERT INTO users(id,email,name,password_hash,role) VALUES($1,'admin@example.invalid','Admin','fixture','admin')",
      [actor],
    );
    const saved = await pg.query<{ id: string }>(
      "SELECT beautycore_inventory_save($1,NULL,$2::jsonb) AS id",
      [
        actor,
        JSON.stringify({
          productName: "Preserved shampoo",
          category: "Hair Care",
          unit: "ml",
          currentStock: 42.125,
          minimumThreshold: 3,
          itemType: "consumable",
          active: true,
        }),
      ],
    );
    const identity = saved.rows[0].id;
    const before = (
      await pg.query("SELECT * FROM inventory WHERE id=$1", [identity])
    ).rows;
    const statements = readFileSync(
      "db/migrations/0022_product_batch_codes.sql",
      "utf8",
    )
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    const guarded = () =>
      preservingBusinessRecords(
        statements,
        ["inventory_details", "inventory_transaction_details"],
        {
          columns: {
            inventory_details: ["product_code"],
            inventory_transaction_details: ["batch_id"],
          },
          rows: { inventory_details: "inventory_id" },
        },
      );
    for (let n = 0; n < 2; n++)
      await pg.transaction(async (tx) => {
        for (const s of guarded()) await tx.query(s);
      });
    assert.deepEqual(
      (await pg.query("SELECT * FROM inventory WHERE id=$1", [identity])).rows,
      before,
    );
    const batch = (
      await pg.query<{
        batch_code: string | null;
        legacy_unassigned: boolean;
        remaining_quantity: string;
      }>("SELECT * FROM inventory_batches WHERE inventory_id=$1", [identity])
    ).rows[0];
    assert.equal(batch.legacy_unassigned, true);
    assert.equal(batch.batch_code, null);
    assert.equal(Number(batch.remaining_quantity), 42.125);
    assert.match(
      String(
        (
          await pg.query<{ product_code: string }>(
            "SELECT product_code FROM inventory_details WHERE inventory_id=$1",
            [identity],
          )
        ).rows[0].product_code,
      ),
      /^PROD-/,
    );
    await assert.rejects(
      pg.transaction(async (tx) => {
        for (const s of preservingBusinessRecords(
          ["UPDATE inventory_details SET description='Accidental change'"],
          ["inventory_details"],
          { columns: { inventory_details: ["product_code"] } },
        ))
          await tx.query(s);
      }),
    );
  } finally {
    await pg.close();
  }
});

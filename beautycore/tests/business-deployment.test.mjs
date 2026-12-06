import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { applySavedLookMigrations } from '../scripts/saved-look-migrations.ts';

const scripts = ['apply-inventory.ts', 'apply-product-batches.ts', 'apply-commissions.ts'];

test('Render build installs inventory, batches and commissions in order, preserving existing records on repeat', async () => {
  const pg = new PGlite();
  const originalEnv = { RENDER: process.env.RENDER, DATABASE_URL: process.env.DATABASE_URL };
  const originalArgv = process.argv;
  try {
    await pg.exec(readFileSync('tests/fixtures/business-base.sql', 'utf8'));
    let reachedInventory = false;
    await applySavedLookMigrations(async statements => {
      if (statements.some(s => s.includes('CREATE TABLE IF NOT EXISTS inventory_suppliers')))
        reachedInventory = true;
      if (!reachedInventory)
        await pg.transaction(async tx => { for (const statement of statements) await tx.query(statement); });
    });
    await pg.exec("INSERT INTO inventory(product_name,category,current_stock,minimum_threshold) VALUES('Existing shampoo','Hair Care',12,2)");
    const before = (await pg.query('SELECT to_jsonb(i) AS record FROM inventory i ORDER BY id')).rows;
    test.mock.module('dotenv', { namedExports: { config: () => ({}) } });
    test.mock.module('@neondatabase/serverless', { namedExports: { neon: () => ({
      query: statement => statement,
      transaction: statements => pg.transaction(async tx => {
        const results = [];
        for (const statement of statements) results.push((await tx.query(statement)).rows);
        return results;
      }),
    }) } });
    process.env.RENDER = 'true';
    process.env.DATABASE_URL = 'postgresql://fixture:fixture@database.invalid/fixture';
    process.argv = [...originalArgv, '--render-build'];
    const prebuild = JSON.parse(readFileSync('package.json', 'utf8')).scripts.prebuild;
    const deploymentSteps = prebuild.split(' && ').filter(step => scripts.some(script => step.includes(script)));
    assert.deepEqual(deploymentSteps, scripts.map(script => `tsx scripts/${script} --render-build`));
    for (let run = 0; run < 2; run++) {
      for (const script of scripts) await import(`../scripts/${script}?deployment-test=${run}`);
      assert.deepEqual((await pg.query('SELECT to_jsonb(i) AS record FROM inventory i ORDER BY id')).rows, before);
      const [stock] = (await pg.query('SELECT product_code,remaining_quantity FROM inventory_details JOIN inventory_batches USING (inventory_id)')).rows;
      assert.match(stock.product_code, /^PROD-/);
      assert.equal(Number(stock.remaining_quantity), 12);
      await pg.query('SELECT * FROM appointment_commissions');
      await pg.query('SELECT * FROM appointment_pricing');
    }
  } finally {
    process.argv = originalArgv;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await pg.close();
  }
});

test('local builds skip business migrations without connecting to a database', () => {
  for (const script of scripts) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', `scripts/${script}`, '--render-build'], {
      encoding: 'utf8', timeout: 30000,
      env: { ...process.env, RENDER: 'false', DATABASE_URL: 'invalid-do-not-connect' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Skipping business migration outside Render build/);
  }
});

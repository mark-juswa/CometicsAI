import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

async function main() {
  const renderBuild = process.argv.includes('--render-build');
  if (renderBuild && process.env.RENDER !== 'true') {
    console.log('Skipping booking message migration outside Render build.');
    return;
  }
  if ((!renderBuild && !process.argv.includes('--apply')) || !process.env.DATABASE_URL)
    throw new Error('Explicit apply and database configuration required.');

  const migration = readFileSync(new URL('../db/migrations/0017_booking_messages.sql', import.meta.url), 'utf8');
  // Neon HTTP accepts single statements. Keep the trigger migration atomic.
  // Split only the migration's top-level statements, preserving the PL/pgSQL body.
  const statements = migration.trim().replace(/^BEGIN;\s*/, '').replace(/\s*COMMIT;$/, '')
    .split(/;\s*(?=CREATE |DROP TRIGGER )/);
  const sql = neon(process.env.DATABASE_URL);
  await sql.transaction(statements.map(statement => sql.query(statement)));
  console.log('Booking message migration applied.');
}

main().catch((error) => {
  console.error('Booking message migration failed.', error.code ?? error.message);
  process.exitCode = 1;
});

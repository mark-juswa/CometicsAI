import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const explicitApply = process.argv.includes('--apply');
const renderBuild = process.argv.includes('--render-build');
if (renderBuild && process.env.RENDER !== 'true') process.exit(0);
if ((!explicitApply && !renderBuild) || !process.env.DATABASE_URL)
  throw new Error('Explicit apply and database configuration required.');

const sql = neon(process.env.DATABASE_URL);
for (const statement of readFileSync(new URL('../db/migrations/0020_registration_email_verification.sql', import.meta.url), 'utf8').split(';').map(part => part.trim()).filter(Boolean))
  await sql.query(statement);
console.log('Email verification migration applied.');

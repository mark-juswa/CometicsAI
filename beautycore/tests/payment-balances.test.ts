import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { applySavedLookMigrations } from '../scripts/saved-look-migrations';
import { paymentBalances } from '../lib/business/payment-balances';

test('awaiting payments begins at service completion and clears after full payment', async () => {
  const pg = new PGlite();
  const query = async (sql: string, values: unknown[] = []) => (await pg.query<Record<string, any>>(sql, values)).rows;
  try {
    await pg.exec(readFileSync('tests/fixtures/business-base.sql','utf8'));
    await applySavedLookMigrations(statements => pg.transaction(async tx => { for (const statement of statements) await tx.query(statement); }));
    const admin=randomUUID(), client=randomUUID(), stylist=randomUUID();
    for (const [id,role] of [[admin,'admin'],[client,'client'],[stylist,'stylist']])
      await query('INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,\'fixture\',$4)',[id,role,role+'@example.invalid',role]);
    await query("INSERT INTO stylist_specialties(stylist_id,service_type) VALUES($1,'hair')",[stylist]);
    await query("INSERT INTO stylist_work_settings(stylist_id,available,hours) VALUES($1,true,$2::jsonb)",[stylist,JSON.stringify(Array.from({length:7},(_,day)=>({day,start:'00:00',end:'23:59'})))]);
    const ids: Record<string,string> = {};
    let day = 0;
    for (const status of ['pending','confirmed','in_progress','cancelled','no_show']) {
      const [row]=await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status,total_price) VALUES($1,$2,$3,'hair',(now() AT TIME ZONE 'UTC')+($5::int * interval '1 day'),$4,100) RETURNING id",[client,stylist,status,status,day++]);
      ids[status]=row.id;
    }
    const deps={query,actor:async()=>({id:admin,role:'admin' as const})};
    const read=async()=>{
      const response=await paymentBalances(new Request('http://localhost/api/admin/payment-balances'),deps);
      assert.equal(response.status,200);return response.json();
    };
    assert.equal((await read()).total,0);
    const [completed]=await query("SELECT * FROM beautycore_complete_appointment_with_batches($1,$2,'stylist','[]'::jsonb)",[ids.confirmed,stylist]);
    assert.equal(completed.outcome,'completed');
    let balances=await read();assert.equal(balances.total,1);assert.equal(balances.outstandingTotal,100);assert.equal(balances.appointments[0].id,ids.confirmed);
    await query("SELECT beautycore_record_payment($1,$2,$3,40,'cash','partial',$4)",[client,ids.confirmed,admin,randomUUID()]);
    balances=await read();assert.equal(balances.outstandingTotal,60);assert.equal(balances.appointments[0].paidAmount,40);
    await query("SELECT beautycore_record_payment($1,$2,$3,60,'cash','final',$4)",[client,ids.confirmed,admin,randomUUID()]);
    assert.equal((await read()).total,0);
    const [commission]=await query('SELECT commission_amount FROM appointment_commissions WHERE appointment_id=$1',[ids.confirmed]);
    assert.equal(Number(commission.commission_amount),30);
  } finally { await pg.close(); }
});

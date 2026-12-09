import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {applySavedLookMigrations} from '../scripts/saved-look-migrations';
import {bookingStaff} from '../lib/business/booking-staff';

test('booking dropdown follows each catalog service specialty and excludes inactive, unavailable and booked staff', async()=>{
 const db=new PGlite();
 const query=async(sql:string,values:unknown[]=[]) => (await db.query<Record<string,any>>(sql,values)).rows;
 try {
  await db.exec(readFileSync('tests/fixtures/business-base.sql','utf8'));
  await applySavedLookMigrations(statements=>db.transaction(async tx=>{for(const sql of statements)await tx.query(sql);}));
  const ids=new Map<string,string>();
  for(const type of ['hair','nail','makeup','treatment','aesthetic','massage']){
   const id=randomUUID();ids.set(type,id);
   await query("INSERT INTO users(id,email,name,password_hash,role) VALUES($1,$2,$3,'fixture','stylist')",[id,id+'@example.invalid',type+' specialist']);
   await query('INSERT INTO stylist_specialties VALUES($1,$2)',[id,type]);
   await query("SELECT beautycore_set_work($1,true,$2::jsonb)",[id,JSON.stringify(Array.from({length:7},(_,day)=>({day,start:'09:00',end:'17:00'})))]);
  }
  for(const [type,id] of ids){
   const [service]=await query('SELECT id,name FROM salon_services WHERE active AND service_type=$1 LIMIT 1',[type]);
   const params=new URLSearchParams({serviceId:service.id,serviceName:service.name,serviceType:type});
   const staff=await bookingStaff(query,params);
   assert.deepEqual(staff.map(s=>s.id),[id]);
   assert.deepEqual(staff[0].specialties,[type]);
   params.set('appointmentDate','2030-10-17T02:00:00Z');
   assert.equal((await bookingStaff(query,params)).length,1);
   params.set('appointmentDate','2030-10-17T12:00:00Z');
   assert.equal((await bookingStaff(query,params)).length,0);
  }
  const nail=ids.get('nail')!;
  await query('UPDATE users SET is_active=false WHERE id=$1',[nail]);
  assert.equal((await bookingStaff(query,new URLSearchParams({serviceType:'nail'}))).length,0);
  await query('UPDATE users SET is_active=true WHERE id=$1',[nail]);
  await query('UPDATE stylist_work_settings SET available=false WHERE stylist_id=$1',[nail]);
  assert.equal((await bookingStaff(query,new URLSearchParams({serviceType:'nail'}))).length,0);
  await query('UPDATE stylist_work_settings SET available=true WHERE stylist_id=$1',[nail]);
  const client=randomUUID();await query("INSERT INTO users(id,email,name,password_hash,role) VALUES($1,'client@example.invalid','Client','fixture','client')",[client]);
  await query("INSERT INTO appointments(client_id,stylist_id,service_name,service_type,appointment_date,status) VALUES($1,$2,'Gel Manicure','nail','2030-10-17T02:00:00','confirmed')",[client,nail]);
  assert.equal((await bookingStaff(query,new URLSearchParams({serviceType:'nail',appointmentDate:'2030-10-17T02:00:00Z'}))).length,0);
 } finally {await db.close();}
});

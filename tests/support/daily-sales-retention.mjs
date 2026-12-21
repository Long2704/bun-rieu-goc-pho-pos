import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export async function checkDailySalesRetention(db,owner){
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(id=owner)=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');};
 const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,normalize(v)])):typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)?new Date(value).toISOString():value;
 const snapshot=async names=>{const out={};for(const n of names)out[n]=(await db.query('select to_jsonb(t) v from public.'+n+' t order by to_jsonb(t)::text')).rows;return normalize(out);};
 const financial=['orders','order_items','bills','bill_items','bill_orders','table_sessions','audit_log'],before=await snapshot(financial);
 const sql=readFileSync(new URL('../../supabase/migrations/20261109173818_daily_seven_calendar_day_retention.sql',import.meta.url),'utf8').replace(/^begin;\s*$/m,'').replace(/^commit;\s*$/m,'');
 await db.exec("begin;set local time zone 'America/Los_Angeles'");
 async function rejected(fn,re){await db.exec('savepoint expected_failure');try{await assert.rejects(fn,re);}finally{await db.exec('rollback to savepoint expected_failure;release savepoint expected_failure');}}
 try{
  const configs=['profiles','restaurant_tables','menu_items','kitchen_image_tickets','kitchen_image_uploads'],protectedBefore=await snapshot(configs);
  await db.exec('create schema cron;create table cron.job(jobid bigint generated always as identity primary key,jobname text unique,schedule text,command text,active boolean default true)');
  await db.exec(`create function cron.schedule(p_name text,p_schedule text,p_command text) returns bigint language plpgsql as $$declare v_id bigint;begin insert into cron.job(jobname,schedule,command) values(p_name,p_schedule,p_command) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command,active=true returning jobid into v_id;return v_id;end$$`);
  await db.exec("select cron.schedule('pos-weekly-sales-retention','0 20 * * 0','select public.run_weekly_sales_cleanup();')");
  await db.exec(sql);await db.exec(sql);assert.deepEqual(await snapshot(financial),before,'install/reschedule never deletes sales');assert.equal((await one('select count(*)::int n from cron.job')).n,1);assert.equal((await one('select schedule from cron.job')).schedule,'0 20 * * *');assert.equal((await one('select enabled from sales_retention_settings')).enabled,false);
  assert.equal((await one("select public.sales_retention_cutoff()=(date_trunc('day',statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')-interval '6 days') at time zone 'Asia/Ho_Chi_Minh' ok")).ok,true);
  const jobs=await one('select jsonb_agg(j order by jobid) jobs from cron.job j');
  await db.exec(readFileSync(new URL('../../supabase/migrations/20261222000300_thirty_day_sales_retention.sql',import.meta.url),'utf8'));
  assert.deepEqual(await one('select jsonb_agg(j order by jobid) jobs from cron.job j'),jobs);
  assert.deepEqual(await snapshot(financial),before);
  assert.equal((await one("select public.sales_retention_cutoff()=(date_trunc('day',statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')-interval '29 days') at time zone 'Asia/Ho_Chi_Minh' ok")).ok,true);
  const food=await one("select id,price from menu_items where category='bun' and is_active and not is_out limit 1");
  async function sale(offset='-1 microsecond',done=true){
   await as();const request=crypto.randomUUID(),order=(await one('select public.submit_order(1,$1,$2::jsonb) id',[request,JSON.stringify([{menu_item_id:food.id,qty:1,expected_price:food.price}])])).id;
   const session=(await one('select session_id from orders where id=$1',[order])).session_id;
   if(done)await one('select public.complete_kitchen_order($1)',[order]);
   const ids=(await db.query('select id from order_items where order_id=$1',[order])).rows.map(i=>i.id);
   const bill=(await one("select public.pay_bill($1,gen_random_uuid(),'cash',$2::uuid[],1,'amount',0,null) id",[session,ids])).id;
   await db.exec('reset role');await db.query("update orders set created_at=public.sales_retention_cutoff()+$1::interval,done_at=case when status='done' then public.sales_retention_cutoff()+$1::interval else null end where id=$2",[offset,order]);
   await db.query('update table_sessions set opened_at=public.sales_retention_cutoff()+$1::interval,closed_at=public.sales_retention_cutoff()+$1::interval where id=$2',[offset,session]);await db.query('update bills set paid_at=public.sales_retention_cutoff()+$1::interval where id=$2',[offset,bill]);await db.query('update audit_log set created_at=public.sales_retention_cutoff()+$1::interval where session_id=$2',[offset,session]);return{request,order,session,bill};
  }
  const old=await sale(),boundary=await sale('0 seconds'),recent=await sale('6 days'),cooking=await sale('-2 days',false),recentBill=await sale(),recentDone=await sale(),recentAudit=await sale(),linkedOld=await sale(),linkedRecent=await sale('2 days');
  await db.query("update bills set paid_at=public.sales_retention_cutoff()+interval '1 second' where id=$1",[recentBill.bill]);await db.query("update orders set done_at=public.sales_retention_cutoff()+interval '1 second' where id=$1",[recentDone.order]);await db.query("update audit_log set created_at=public.sales_retention_cutoff()+interval '1 second' where session_id=$1",[recentAudit.session]);await db.query('insert into bill_orders(bill_id,order_id) values($1,$2)',[linkedOld.bill,linkedRecent.order]);
  const candidates=(await db.query('select id from public.sales_retention_candidates()')).rows.map(r=>r.id);assert.ok(candidates.includes(old.session));for(const s of [boundary,recent,cooking,recentBill,recentDone,recentAudit,linkedOld,linkedRecent])assert.ok(!candidates.includes(s.session),'protect '+s.session);
  assert.deepEqual((await one('select public.run_weekly_sales_cleanup() r')).r,{skipped:'paused'});
  for(const n of [2,3,4,5]){await as(`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`);await rejected(()=>one('select public.get_sales_retention_status()'),/Chỉ Owner/);await rejected(()=>one('select public.run_weekly_sales_cleanup()'),/permission denied/);}
  await db.exec('reset role;set role anon');await rejected(()=>one('select public.sales_retention_cutoff()'),/permission denied/);await rejected(()=>one('select public.get_sales_retention_status()'),/permission denied/);
  await as();const status=(await one('select public.get_sales_retention_status() r')).r;assert.equal(status.retention_days,30);assert.equal(status.retention_mode,'calendar_days');assert.equal(status.schedule_kind,'daily');assert.equal(status.scheduled,true);assert.ok(Date.parse(status.next_run)>Date.now());assert.equal((await one("select extract(hour from $1::timestamptz at time zone 'Asia/Ho_Chi_Minh') h",[status.next_run])).h,'3');await one('select public.set_sales_retention_enabled(true)');await rejected(()=>one('select public.run_weekly_sales_cleanup()'),/permission denied/);await db.exec('reset role');
  await db.exec('create table public.daily_retention_fk_guard(session_id uuid references table_sessions(id))');await db.query('insert into daily_retention_fk_guard values($1)',[old.session]);const beforeFailed=await snapshot(financial);await rejected(()=>one('select public.run_weekly_sales_cleanup()'),/foreign key/);assert.deepEqual(await snapshot(financial),beforeFailed);await db.exec('drop table daily_retention_fk_guard');
  const max=(await one('select max(invoice_no) n from bills')).n;const result=(await one('select public.run_weekly_sales_cleanup() r')).r;assert.equal(result.sessions,candidates.length);assert.equal((await one('select count(*)::int n from bills where id=$1',[old.bill])).n,0);for(const s of [boundary,recent,cooking,recentBill,recentDone,recentAudit,linkedOld,linkedRecent])assert.equal((await one('select count(*)::int n from bills where id=$1',[s.bill])).n,1);assert.deepEqual(await snapshot(configs),protectedBefore);
  assert.equal((await one('select cutoff=public.sales_retention_cutoff() ok from sales_retention_runs order by id desc limit 1')).ok,true);
  await as();await rejected(()=>one('select public.submit_order(1,$1,$2::jsonb)',[old.request,JSON.stringify([{menu_item_id:food.id,qty:1}])]),/Mã đơn đã hết thời gian lưu/);const next=await sale('6 days');assert.ok(Number((await one('select invoice_no n from bills where id=$1',[next.bill])).n)>Number(max));assert.equal((await one('select public.run_weekly_sales_cleanup() r')).r.invoices,0);await as();await one('select public.set_sales_retention_enabled(false)');await db.exec('reset role');assert.deepEqual((await one('select public.run_weekly_sales_cleanup() r')).r,{skipped:'paused'});
  console.log('PASS daily 30-calendar-day retention: Vietnam midnight cutoff independent of session timezone, exact boundary retained, old settled sessions only, recent payment/completion/audit and linked session protection, roles/paused state, atomic FK rollback, anti-replay, invoice continuity, next daily 03:00 run, idempotent reschedule and no deletion on installation.');
 }finally{await db.exec('rollback;reset role');}
 assert.deepEqual(await snapshot(financial),before);
}

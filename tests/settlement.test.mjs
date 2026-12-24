import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
test('moderator settlement conserves coins, rejects conflicts, exactly once, refunds and legacy',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create schema auth; create role anon; create role authenticated;
  grant usage on schema public,auth to anon,authenticated;
  create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
   'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';`);
  let ids=Array.from({length:12},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
  for(const id of ids)await db.query("insert into auth.users values($1,'{}')",[id]);
  const [mod,author,...voters]=ids;
  const admin=()=>db.exec('reset role');
  const login=async id=>{await admin();await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated')};
  const one=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
  const migr=async f=>db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
  const checkBalance=async(id,b)=>{await login(id);assert.equal(Number(await one('select balance from public.wallets')),b)};
  await migr('20261223000100_test_mvp.sql');
  await login(author);await one('select public.claim_weekly_coins()');
  const legacy=await one("insert into public.disputes(question,category,closes_at) values ('Legacy dispute untouched','Спорт',now()+interval '1 day') returning id");
  await admin();await migr('20261223000200_dispute_criterion.sql');await migr('20261224113738_dispute_settlement.sql');
  await db.query('insert into spore_private.moderators(user_id) values($1)',[mod]);
  await db.exec('set role anon');await assert.rejects(db.query('select public.is_moderator()'),/permission denied/);
  const settle=(id,result,ev=null)=>one('select public.settle_dispute($1,$2,$3,$4)',[id,result,'Проверено по согласованному правилу.',ev]);
  await login(author);assert.equal(await one('select public.is_moderator()'),false);
  await assert.rejects(db.query("insert into spore_private.moderators(user_id) values($1)",[author]),/permission denied/);
  const make=()=>one("insert into public.disputes(question,category,closes_at,victory_criterion,resolution_method,resolution_source) values ('Settlement fixture debate','Спорт',now()+interval '1 day','Да, если результат подтверждён до даты закрытия.','source','FIFA') returning id");
  const a=await make(), b=await make(), c=await make(), d=await make(), e=await make(), own=await make();
  await assert.rejects(settle(a,'yes'),/MODERATOR_REQUIRED/);
  await login(mod); assert.equal(await one('select public.is_moderator()'),true);
  await assert.rejects(settle(a,'yes','https://example.com/result'),/SETTLEMENT_TOO_EARLY/);
  for(let i=0;i<voters.length;i++){await login(voters[i]);await one('select public.claim_weekly_coins()');await one('select public.cast_vote($1,$2)',[a,i<6?'yes':'no'])}
  // Remainder test: 4 votes with 3 winners: 200/3 = 67,67,66.
  for(let i=0;i<4;i++){await login(voters[i]);await one('select public.cast_vote($1,$2)',[b,i<3?'yes':'no'])}
  await login(voters[4]);await one("select public.cast_vote($1,'yes')",[c]);
  await login(voters[5]);await one("select public.cast_vote($1,'yes')",[d]);
  await login(voters[6]);await one("select public.cast_vote($1,'yes')",[legacy]);
  await login(mod);await one('select public.claim_weekly_coins()');await one("select public.cast_vote($1,'yes')",[own]);
  const authored=await make();
  await admin();await db.exec("update public.disputes set closes_at=created_at-interval '1 second'");
  await login(mod);
  await assert.rejects(settle(own,'cancelled'),/MODERATOR_CONFLICT/);
  await assert.rejects(settle(authored,'cancelled'),/MODERATOR_CONFLICT/);
  await assert.rejects(settle(legacy,'yes','https://example.com/result'),/LEGACY_CANCEL_ONLY/);
  await assert.rejects(settle(a,'no'),/EVIDENCE_REQUIRED/);
  await assert.rejects(settle(a,'no','javascript:alert(1)'),/INVALID_EVIDENCE/);
  assert.equal(await settle(a,'no','https://example.com/result'),'no');
  await assert.rejects(settle(a,'no','https://example.com/result'),/ALREADY_SETTLED/);
  assert.equal(await settle(b,'yes','https://example.com/result'),'yes');
  assert.equal(await settle(c,'no'),'cancelled'); // no winning side -> refund
  assert.equal(await settle(d,'cancelled'),'cancelled');
  assert.equal(await settle(e,'yes'),'cancelled'); // no votes -> no credits
  assert.equal(await settle(legacy,'cancelled'),'cancelled');
  await admin();
  const result=async id=>(await db.query('select outcome,settlement_pool,settlement_winners,settlement_reason from public.disputes where id=$1',[id])).rows[0];
  const ra=await result(a);assert.equal(ra.outcome,'no');assert.equal(Number(ra.settlement_pool),500);assert.equal(Number(ra.settlement_winners),4);
  const credits=async id=>(await db.query('select credited from public.settlement_credits where dispute_id=$1 order by user_id',[id])).rows.map(r=>Number(r.credited));
  assert.deepEqual(await credits(a),[0,0,0,0,0,0,125,125,125,125]);
  assert.deepEqual(await credits(b),[67,67,66,0]);
  assert.deepEqual(await credits(c),[50]);assert.deepEqual(await credits(d),[50]);assert.deepEqual(await credits(e),[]);assert.deepEqual(await credits(legacy),[50]);
  assert.equal((await result(c)).settlement_reason,'no_winners');assert.equal((await result(e)).settlement_reason,'no_votes');
  for(const id of [a,b,c,d,e,legacy])assert.equal((await credits(id)).reduce((x,y)=>x+y,0),Number((await result(id)).settlement_pool));
  await checkBalance(voters[6],175); // 100 - 50 - 50 + 125 + 50
  assert.equal(Number(await one('select count(*) from public.settlement_credits')),2);
  assert.equal(Number(await one('select count(*) from public.settlement_credits where user_id=$1',[voters[7]])),0);
  await assert.rejects(db.query('update public.settlement_credits set credited=999'),/permission denied/);
  await assert.rejects(db.query("update public.disputes set outcome='yes' where id=$1",[a]),/permission denied/);
 }finally{await db.close()}
});

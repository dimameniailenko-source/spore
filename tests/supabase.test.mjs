import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('isolated PostgreSQL migration: roles, weekly coins, shared data, vote invariants', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create schema auth;
      create role anon;
      create role authenticated;
      grant usage on schema public,auth to anon,authenticated;
      create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
      insert into auth.users values
        ('00000000-0000-4000-8000-000000000001','{"username":"Tester A"}'),
        ('00000000-0000-4000-8000-000000000002','{"username":"Tester B"}');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20261223000100_test_mvp.sql',import.meta.url),'utf8'));
    const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
    const admin=()=>db.exec('reset role');
    const login=async id=>{await admin();await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated')};
    const one=async (sql, params=[]) => Object.values((await db.query(sql,params)).rows[0])[0];
    const balance=()=>one('select public.claim_weekly_coins()');
    await db.exec("set role anon");
    await assert.rejects(db.query('select public.claim_weekly_coins()'),/permission denied/);
    await assert.rejects(db.query('select * from public.disputes'),/permission denied/);
    await login(a);
    assert.equal(Number(await balance()),100);
    assert.equal(Number(await balance()),100);
    assert.equal(Number(await one('select count(*) from public.weekly_grants')),1);
    assert.equal(await one("select week_start = date_trunc('week', now() at time zone 'UTC')::date from public.weekly_grants"),true);
    await assert.rejects(db.query("update public.wallets set balance=9999"),/permission denied/);
    await assert.rejects(db.query("insert into public.weekly_grants(user_id,week_start) values ($1,current_date)",[a]),/permission denied/);
    const make=()=>one("insert into public.disputes(question,category,closes_at) values ('Will the test succeed?','Технологии',now()+interval '1 day') returning id");
    const id=await make(), id2=await make(), id3=await make();
    await assert.rejects(db.query("insert into public.disputes(question,category,closes_at) values ('Invalid past date','Спорт',now()-interval '1 day')"),/row-level security/);
    await assert.rejects(db.query("insert into public.disputes(question,category,closes_at,author_id) values ('Spoofed author','Спорт',now()+interval '1 day',$1)",[b]),/permission denied/);
    assert.equal(Number(await one("select public.cast_vote($1,'yes')",[id])),50);
    await assert.rejects(db.query("select public.cast_vote($1,'no')",[id]),/ALREADY_VOTED/);
    assert.equal(Number(await balance()),50);
    await assert.rejects(db.query("insert into public.votes(user_id,dispute_id,side,amount) values ($1,$2,'yes',50)",[a,id2]),/permission denied/);
    await assert.rejects(db.query("update public.disputes set yes_count=100 where id=$1",[id]),/permission denied/);
    assert.equal(Number(await one("select public.cast_vote($1,'no')",[id2])),0);
    await assert.rejects(db.query("select public.cast_vote($1,'yes')",[id3]),/INSUFFICIENT_COINS/);
    assert.equal(Number(await one('select count(*) from public.votes')),2);
    await login(b);
    assert.equal(Number(await balance()),100);
    assert.equal(Number(await one('select count(*) from public.wallets')),1);
    assert.equal(Number(await one('select count(*) from public.votes')),0);
    assert.equal(Number(await one('select count(*) from public.disputes')),3);
    await assert.rejects(db.query("insert into public.comments(user_id,dispute_id,text) values ($1,$2,'Spoof')",[a,id]),/permission denied/);
    await db.query("insert into public.comments(dispute_id,text) values ($1,'From tester B')",[id]);
    assert.equal(Number(await one("select public.cast_vote($1,'no')",[id])),50);
    assert.equal(Number(await one("select yes_count+no_count from public.disputes where id=$1",[id])),2);
    await login(a);
    assert.equal(await one("select text from public.comments where dispute_id=$1",[id]),'From tester B');
    assert.equal(Number(await one("select count(*) from public.wallets where user_id=$1",[b])),0);
    await admin();
    await db.query("update public.weekly_grants set week_start=week_start-7 where user_id=$1",[a]);
    await db.query("update public.disputes set closes_at=now()-interval '1 day' where id=$1",[id3]);
    await login(a);
    assert.equal(Number(await balance()),100);
    assert.equal(Number(await balance()),100);
    assert.equal(Number(await one('select count(*) from public.weekly_grants')),2);
    await assert.rejects(db.query("select public.cast_vote($1,'yes')",[id3]),/DISPUTE_CLOSED/);
    assert.equal(Number(await balance()),100);
  } finally { await db.close() }
});

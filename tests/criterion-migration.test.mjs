import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {normalizeCriterion,safeLink} from '../preview/shared/criterion.mjs';
test('all three UI methods, required criterion and safe links',()=>{
  const criterion='Да, если официальный отчёт подтверждает результат.';
  assert.equal(normalizeCriterion({criterion,method:'source',source:'FIFA'}).resolution_source,'FIFA');
  assert.equal(normalizeCriterion({criterion,method:'link',link:'https://example.com/result'}).resolution_url,'https://example.com/result');
  assert.equal(normalizeCriterion({criterion,method:'mutual',source:'hidden',link:'hidden'}).resolution_source,null);
  for(const values of [{criterion:'',method:'mutual'},{criterion,method:'source',source:' '},{criterion,method:'link',link:'javascript:alert(1)'},{criterion,method:'link',link:'https://user:pass@example.com'},{criterion,method:'invented'}])assert.throws(()=>normalizeCriterion(values));
  assert.equal(safeLink('data:text/html,test'),null);
});
test('migration preserves legacy, rejects incomplete new disputes, freezes agreed rules, leaves voting intact',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      create schema auth; create role anon; create role authenticated;
      grant usage on schema public,auth to anon,authenticated;
      create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
      insert into auth.users values ('00000000-0000-4000-8000-000000000001','{"username":"Tester A"}');
    `);
    for(const name of ['20261223000100_test_mvp.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false); set role authenticated; select public.claim_weekly_coins()");
    const one=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
    const legacy=await one("insert into public.disputes(question,category,closes_at) values ('Legacy dispute untouched','Спорт',now()+interval '1 day') returning id");
    const before=(await db.query('select * from public.disputes where id=$1',[legacy])).rows[0];
    await db.exec('reset role');
    await db.exec(await readFile(new URL('../supabase/migrations/20261223000200_dispute_criterion.sql',import.meta.url),'utf8'));
    const after=(await db.query('select * from public.disputes where id=$1',[legacy])).rows[0];
    assert.deepEqual(Object.fromEntries(Object.keys(before).map(k=>[k,after[k]])),before);
    assert.equal(after.victory_criterion,null);
    assert.equal(after.resolution_method,null);
    await db.exec('set role authenticated');
    await assert.rejects(db.query("insert into public.disputes(question,category,closes_at) values ('Legacy client must fail','Спорт',now()+interval '1 day')"),/CRITERION_REQUIRED/);
    const make=async (method,source,url,c='Да, если итог опубликован до срока.')=>one("insert into public.disputes(question,category,closes_at,victory_criterion,resolution_method,resolution_source,resolution_url) values ('New agreement test','Спорт',now()+interval '1 day',$1,$2,$3,$4) returning id",[c,method,source,url]);
    for(const vals of [['source',null,null],['source',' ',null],['link',null,null],['link',null,'javascript:alert(1)'],['link',null,'https://user@example.com'],['mutual','not allowed',null],['mutual',null,null,' '],['invalid',null,null]])await assert.rejects(make(...vals),/check constraint/);
    const id=await make('source','FIFA',null);
    await make('link',null,'https://example.com/result');
    await make('mutual',null,null);
    await assert.rejects(db.query("update public.disputes set victory_criterion='Changed rule' where id=$1",[id]),/permission denied/);
    assert.equal(Number(await one("select public.cast_vote($1,'yes')",[id])),50);
    assert.equal(Number(await one('select yes_count from public.disputes where id=$1',[id])),1);
    assert.equal(await one('select victory_criterion from public.disputes where id=$1',[id]),'Да, если итог опубликован до срока.');
    await db.exec('reset role');
    await assert.rejects(db.query("update public.disputes set victory_criterion='Changed rule' where id=$1",[id]),/CRITERION_IMMUTABLE/);
    await assert.rejects(db.query("update public.disputes set victory_criterion='Invented rule',resolution_method='mutual' where id=$1",[legacy]),/CRITERION_IMMUTABLE/);
  }finally{await db.close()}
});

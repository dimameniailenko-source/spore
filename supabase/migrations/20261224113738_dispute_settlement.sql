-- Moderator resolution for free, non-convertible virtual points only.
-- Existing disputes/votes/wallets are untouched. No moderator is provisioned here.
begin;
create schema if not exists spore_private;
revoke all on schema spore_private from public,anon,authenticated;
create table spore_private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table spore_private.moderators enable row level security;
revoke all on spore_private.moderators from public,anon,authenticated;

alter table public.disputes
  add column outcome text,
  add column settled_at timestamptz,
  add column settled_by uuid references auth.users(id),
  add column settlement_explanation text,
  add column settlement_evidence_url text,
  add column settlement_reason text,
  add column settlement_pool bigint,
  add column settlement_winners bigint,
  add constraint settlement_shape check (
    (outcome is null and settled_at is null and settled_by is null and settlement_explanation is null
      and settlement_evidence_url is null and settlement_reason is null and settlement_pool is null and settlement_winners is null)
    or (
      outcome is not null and outcome in ('yes','no','cancelled')
      and settled_at is not null and settled_at >= closes_at and settled_by is not null
      and settlement_explanation is not null and char_length(btrim(settlement_explanation)) between 10 and 1000
      and settlement_reason is not null
      and ((outcome='cancelled' and settlement_reason in ('manual_cancel','no_votes','no_winners','legacy'))
        or (outcome in ('yes','no') and settlement_reason='normal'))
      and settlement_pool is not null and settlement_pool>=0
      and settlement_winners is not null and settlement_winners>=0
      and (outcome='cancelled' or settlement_winners>0)
      and (settlement_evidence_url is null or (char_length(settlement_evidence_url)<=1000
        and settlement_evidence_url ~* '^https?://[^[:space:]<>/@?#]+([/?#][^[:space:]<>]*)?$'))
    )
  );

create table public.settlement_credits (
  dispute_id uuid not null,
  user_id uuid not null,
  stake integer not null check (stake=50),
  credited bigint not null check (credited>=0),
  created_at timestamptz not null default now(),
  primary key(dispute_id,user_id),
  foreign key(user_id,dispute_id) references public.votes(user_id,dispute_id)
);
alter table public.settlement_credits enable row level security;
revoke all on public.settlement_credits from public,anon,authenticated;
grant select on public.settlement_credits to authenticated;
create policy credits_owner on public.settlement_credits for select to authenticated using ((select auth.uid())=user_id);
create index settlement_credits_user_idx on public.settlement_credits(user_id);
create index votes_dispute_idx on public.votes(dispute_id);

-- Public entry points are narrowly authorized. No user-editable metadata.
create function public.is_moderator() returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(select 1 from spore_private.moderators where user_id=auth.uid())
$$;
revoke all on function public.is_moderator() from public,anon,authenticated;
grant execute on function public.is_moderator() to authenticated;

-- One global lock order: dispute first, then wallet(s), including settlement.
create or replace function public.cast_vote(p_dispute_id uuid,p_side text) returns bigint
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); available bigint; deadline timestamptz; result text;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_side is null or p_side not in ('yes','no') then raise exception 'INVALID_SIDE'; end if;
  select closes_at,outcome into deadline,result from public.disputes where id=p_dispute_id for update;
  if not found then raise exception 'DISPUTE_NOT_FOUND'; end if;
  if deadline<=clock_timestamp() or result is not null then raise exception 'DISPUTE_CLOSED'; end if;
  available:=public.claim_weekly_coins();
  -- Recheck after a potentially waiting wallet lock.
  if deadline<=clock_timestamp() then raise exception 'DISPUTE_CLOSED'; end if;
  if exists(select 1 from public.votes where user_id=uid and dispute_id=p_dispute_id) then raise exception 'ALREADY_VOTED'; end if;
  if available<50 then raise exception 'INSUFFICIENT_COINS'; end if;
  insert into public.votes(user_id,dispute_id,side,amount) values(uid,p_dispute_id,p_side,50);
  update public.wallets set balance=balance-50 where user_id=uid returning balance into available;
  update public.disputes set yes_count=yes_count+case when p_side='yes' then 1 else 0 end,
    no_count=no_count+case when p_side='no' then 1 else 0 end where id=p_dispute_id;
  return available;
end
$$;
revoke all on function public.cast_vote(uuid,text) from public,anon,authenticated;
grant execute on function public.cast_vote(uuid,text) to authenticated;

create function public.settle_dispute(
 p_dispute_id uuid,p_result text,p_explanation text,p_evidence_url text default null
) returns text language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); d public.disputes%rowtype;
 decision text:=p_result; reason text:='normal';
 explanation text:=btrim(coalesce(p_explanation,''));
 evidence text:=nullif(btrim(coalesce(p_evidence_url,'')),'');
 pool bigint; ballots bigint; winners bigint; credited_total bigint;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 -- Lock role assignment against concurrent administrative revocation until transaction ends.
 perform 1 from spore_private.moderators where user_id=uid for key share;
 if not found then raise exception 'MODERATOR_REQUIRED'; end if;
 if decision is null or decision not in ('yes','no','cancelled') then raise exception 'INVALID_OUTCOME'; end if;
 if char_length(explanation) not between 10 and 1000 then raise exception 'EXPLANATION_REQUIRED'; end if;
 if evidence is not null and (char_length(evidence)>1000 or evidence !~* '^https?://[^[:space:]<>/@?#]+([/?#][^[:space:]<>]*)?$') then raise exception 'INVALID_EVIDENCE'; end if;
 select * into d from public.disputes where id=p_dispute_id for update;
 if not found then raise exception 'DISPUTE_NOT_FOUND'; end if;
 if d.outcome is not null then raise exception 'ALREADY_SETTLED'; end if;
 if d.closes_at>clock_timestamp() then raise exception 'SETTLEMENT_TOO_EARLY'; end if;
 if d.author_id=uid or exists(select 1 from public.votes where dispute_id=d.id and user_id=uid) then raise exception 'MODERATOR_CONFLICT'; end if;
 if d.victory_criterion is null then
   if decision<>'cancelled' then raise exception 'LEGACY_CANCEL_ONLY'; end if;
   reason:='legacy';
 elsif decision='cancelled' then reason:='manual_cancel';
 end if;
 select count(*),coalesce(sum(amount),0),count(*) filter(where side=decision)
   into ballots,pool,winners from public.votes where dispute_id=d.id;
 if ballots=0 then decision:='cancelled';reason:='no_votes';
 elsif decision<>'cancelled' and winners=0 then decision:='cancelled';reason:='no_winners';
 end if;
 if decision in ('yes','no') and d.resolution_method in ('source','link') and evidence is null then raise exception 'EVIDENCE_REQUIRED'; end if;
 if decision='cancelled' then winners:=0; end if;
 -- Serialize wallet updates in stable ID order across settlements.
 perform w.user_id from public.wallets w
   where w.user_id in (select v.user_id from public.votes v where v.dispute_id=d.id)
   order by w.user_id for update;
 if (select count(*) from public.wallets w join public.votes v on v.user_id=w.user_id where v.dispute_id=d.id)<>ballots then
   raise exception 'WALLET_MISSING';
 end if;
 -- Every participant gets a ledger record, including 0 for losing sides.
 -- Stakes are fixed at 50; each winner receives floor(pool/winners), the first
 -- pool%winners by stable user UUID receive one additional coin. No creation/burn.
 if decision='cancelled' then
   insert into public.settlement_credits(dispute_id,user_id,stake,credited)
     select dispute_id,user_id,amount,amount from public.votes where dispute_id=d.id;
 else
   insert into public.settlement_credits(dispute_id,user_id,stake,credited)
     select v.dispute_id,v.user_id,v.amount,
       case when v.side=decision then pool/winners+
         case when row_number() over(partition by v.side order by v.user_id)<=mod(pool,winners) then 1 else 0 end
       else 0 end
     from public.votes v where v.dispute_id=d.id;
 end if;
 select coalesce(sum(credited),0) into credited_total from public.settlement_credits where dispute_id=d.id;
 if credited_total<>pool then raise exception 'SETTLEMENT_SUM_MISMATCH'; end if;
 update public.wallets w set balance=w.balance+c.credited
   from public.settlement_credits c where c.dispute_id=d.id and c.user_id=w.user_id;
 update public.disputes set outcome=decision,settled_at=clock_timestamp(),settled_by=uid,
   settlement_explanation=explanation,settlement_evidence_url=evidence,settlement_reason=reason,
   settlement_pool=pool,settlement_winners=winners where id=d.id;
 return decision;
end
$$;
revoke all on function public.settle_dispute(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.settle_dispute(uuid,text,text,text) to authenticated;
commit;

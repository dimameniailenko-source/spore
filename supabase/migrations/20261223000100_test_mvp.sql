-- New isolated TEST project only. Fails if these tables already exist.
begin;
create table public.users (
  id uuid primary key references auth.users(id),
  username text not null check (char_length(username) between 2 and 24),
  created_at timestamptz not null default now()
);
create table public.wallets (
  user_id uuid primary key references public.users(id),
  balance bigint not null default 0 check (balance >= 0)
);
create table public.weekly_grants (
  user_id uuid not null references public.users(id),
  week_start date not null check (extract(isodow from week_start) = 1),
  amount integer not null default 100 check (amount = 100),
  created_at timestamptz not null default now(),
  primary key(user_id, week_start)
);
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(btrim(question)) between 10 and 160),
  category text not null check (category in ('Политика','Спорт','Технологии','Финансы','Развлечения','Другое')),
  closes_at timestamptz not null,
  author_id uuid not null default auth.uid() references public.users(id),
  yes_count bigint not null default 0 check (yes_count >= 0),
  no_count bigint not null default 0 check (no_count >= 0),
  created_at timestamptz not null default now()
);
create table public.votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  dispute_id uuid not null references public.disputes(id),
  side text not null check (side in ('yes','no')),
  amount integer not null check (amount = 50),
  created_at timestamptz not null default now(),
  unique(user_id, dispute_id)
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users(id),
  dispute_id uuid not null references public.disputes(id),
  text text not null check (char_length(btrim(text)) between 1 and 400),
  created_at timestamptz not null default now()
);
create index disputes_feed_idx on public.disputes(created_at desc);
create index comments_dispute_idx on public.comments(dispute_id, created_at desc);

alter table public.users enable row level security;
alter table public.wallets enable row level security;
alter table public.weekly_grants enable row level security;
alter table public.disputes enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;

-- Remove Supabase default grants before defining the minimal API.
revoke all on public.users,public.wallets,public.weekly_grants,public.disputes,public.votes,public.comments from public,anon,authenticated;
grant select on public.users,public.disputes,public.comments to authenticated;
grant select on public.wallets,public.weekly_grants,public.votes to authenticated;
grant insert(question,category,closes_at) on public.disputes to authenticated;
grant insert(dispute_id,text) on public.comments to authenticated;

create policy users_read on public.users for select to authenticated using (true);
create policy wallet_owner on public.wallets for select to authenticated using (user_id = auth.uid());
create policy grants_owner on public.weekly_grants for select to authenticated using (user_id = auth.uid());
create policy disputes_read on public.disputes for select to authenticated using (true);
create policy disputes_create on public.disputes for insert to authenticated with check (author_id = auth.uid() and closes_at > now() and yes_count = 0 and no_count = 0);
create policy votes_owner on public.votes for select to authenticated using (user_id = auth.uid());
create policy comments_read on public.comments for select to authenticated using (true);
create policy comments_create on public.comments for insert to authenticated with check (user_id = auth.uid());

-- UTC ISO Monday, no client timestamp or amount. No catch-up grants.
create function public.claim_weekly_coins() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  week date := date_trunc('week', now() at time zone 'UTC')::date;
  name text;
  added integer;
  result bigint;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select left(btrim(coalesce(u.raw_user_meta_data->>'username','')),24) into name from auth.users u where u.id=uid;
  if not found then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(name)<2 then name := 'user-' || left(uid::text,8); end if;
  insert into public.users(id,username) values(uid,name) on conflict(id) do nothing;
  insert into public.wallets(user_id) values(uid) on conflict(user_id) do nothing;
  -- All wallet mutations serialize on the same row.
  perform 1 from public.wallets where user_id=uid for update;
  insert into public.weekly_grants(user_id,week_start) values(uid,week) on conflict(user_id,week_start) do nothing;
  get diagnostics added = row_count;
  if added=1 then update public.wallets set balance=balance+100 where user_id=uid; end if;
  select balance into result from public.wallets where user_id=uid;
  return result;
end;
$$;
revoke all on function public.claim_weekly_coins() from public,anon,authenticated;
grant execute on function public.claim_weekly_coins() to authenticated;

-- One atomic transaction: lock wallet (claim) then dispute (all voters use the same order).
-- No payout, purchases, cash-out, transfer, or client-controlled cost.
create function public.cast_vote(p_dispute_id uuid,p_side text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  available bigint;
  deadline timestamptz;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_side is null or p_side not in ('yes','no') then raise exception 'INVALID_SIDE'; end if;
  available := public.claim_weekly_coins();
  select closes_at into deadline from public.disputes where id=p_dispute_id for update;
  if not found then raise exception 'DISPUTE_NOT_FOUND'; end if;
  if deadline <= clock_timestamp() then raise exception 'DISPUTE_CLOSED'; end if;
  if exists(select 1 from public.votes where user_id=uid and dispute_id=p_dispute_id) then raise exception 'ALREADY_VOTED'; end if;
  if available < 50 then raise exception 'INSUFFICIENT_COINS'; end if;
  insert into public.votes(user_id,dispute_id,side,amount) values(uid,p_dispute_id,p_side,50);
  update public.wallets set balance=balance-50 where user_id=uid returning balance into available;
  update public.disputes set yes_count=yes_count+case when p_side='yes' then 1 else 0 end,
      no_count=no_count+case when p_side='no' then 1 else 0 end where id=p_dispute_id;
  return available;
end;
$$;
revoke all on function public.cast_vote(uuid,text) from public,anon,authenticated;
grant execute on function public.cast_vote(uuid,text) to authenticated;
commit;

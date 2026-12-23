-- Add immutable, upfront judging agreements. Existing disputes are left untouched.
begin;
alter table public.disputes
  add column victory_criterion text,
  add column resolution_method text,
  add column resolution_source text,
  add column resolution_url text;

-- Legacy rows have all four NULL. New rows must satisfy a complete method's shape.
alter table public.disputes add constraint dispute_criterion_shape check (
  (victory_criterion is null and resolution_method is null and resolution_source is null and resolution_url is null)
  or (
    victory_criterion is not null and char_length(btrim(victory_criterion)) between 10 and 800
    and resolution_method is not null
    and (
      (resolution_method = 'source' and resolution_source is not null
        and char_length(btrim(resolution_source)) between 2 and 120 and resolution_url is null)
      or (resolution_method = 'link' and resolution_source is null and resolution_url is not null
        and char_length(resolution_url) <= 1000
        and resolution_url ~* '^https?://[^[:space:]<>/@?#]+([/?#][^[:space:]<>]*)?$')
      or (resolution_method = 'mutual' and resolution_source is null and resolution_url is null)
    )
  )
);

-- A BEFORE INSERT trigger permits legacy rows to remain NULL without allowing new ones.
create function public.require_new_dispute_criterion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.victory_criterion is null or new.resolution_method is null then
    raise exception 'CRITERION_REQUIRED';
  end if;
  return new;
end;
$$;
revoke all on function public.require_new_dispute_criterion() from public,anon,authenticated;
create trigger require_new_dispute_criterion
before insert on public.disputes for each row execute function public.require_new_dispute_criterion();

-- Existing vote RPC updates counts; it must not alter any agreed rules.
create function public.freeze_dispute_criterion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if row(new.victory_criterion,new.resolution_method,new.resolution_source,new.resolution_url)
     is distinct from row(old.victory_criterion,old.resolution_method,old.resolution_source,old.resolution_url)
  then raise exception 'CRITERION_IMMUTABLE'; end if;
  return new;
end;
$$;
revoke all on function public.freeze_dispute_criterion() from public,anon,authenticated;
create trigger freeze_dispute_criterion
before update on public.disputes for each row execute function public.freeze_dispute_criterion();

grant insert(victory_criterion,resolution_method,resolution_source,resolution_url) on public.disputes to authenticated;
commit;

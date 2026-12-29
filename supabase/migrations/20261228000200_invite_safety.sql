begin;
create table sq_private.blocks (
  blocker uuid references sq_private.players on delete cascade,
  blocked uuid references sq_private.players on delete cascade,
  primary key(blocker,blocked),
  check(blocker<>blocked)
);
create table sq_private.reports (
  favour uuid references public.favours on delete cascade,
  reporter uuid references sq_private.players on delete cascade,
  reason text not null check(reason in ('Spam','Harassment','Unsafe request','Other')),
  primary key(favour,reporter)
);
alter table sq_private.blocks enable row level security;
alter table sq_private.reports enable row level security;
revoke all on sq_private.blocks,sq_private.reports from public,anon,authenticated;

-- Serialize claims with a concurrent block for the same pair. A failed claim also
-- rolls back the invite's used flag. Existing accepted obligations are unchanged.
create function sq_private.lock_pair(a uuid,b uuid) returns void language sql
set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended(least(a,b)::text||greatest(a,b)::text,0))
$$;
create function sq_private.guard_claim() returns trigger language plpgsql
set search_path='' as $$
begin
  perform sq_private.lock_pair(new.sender,new.helper);
  if exists(select from sq_private.blocks where
    (blocker=new.helper and blocked=new.sender) or (blocker=new.sender and blocked=new.helper))
    then raise exception 'This invite is unavailable because of a block.'; end if;
  return new;
end $$;
create trigger guard_claim before update of helper on public.favours
for each row when (new.helper is not null) execute function sq_private.guard_claim();

create function sq_private.safety(fid uuid,reason text) returns void language plpgsql
security definer set search_path='' as $$
declare actor uuid:=auth.uid(); peer uuid;
begin
  select case when actor=sender then helper else sender end into peer
    from public.favours where id=fid and actor in (sender,helper);
  if peer is null then raise exception 'Participant unavailable.'; end if;
  if reason is null then
    perform sq_private.lock_pair(actor,peer);
    insert into sq_private.blocks values(actor,peer) on conflict do nothing;
  else
    insert into sq_private.reports values(fid,actor,reason) on conflict do nothing;
  end if;
end $$;

-- Keep only an aggregate credit for a surviving helper. No deleted user's ID or IOU.
alter table sq_private.players add column retained bigint not null default 0;
create function sq_private.retain_credit() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  update sq_private.players set retained=retained+old.points where id=old.helper;
  return old;
end $$;
create trigger retain_credit after delete on public.favours
for each row when (old.points>0) execute function sq_private.retain_credit();

create function sq_private.balance() returns bigint language sql stable
security definer set search_path='' as $$
  select retained + coalesce((select sum(points) from public.favours where helper=auth.uid()),0)
  from sq_private.players where id=auth.uid()
$$;
create function sq_private.erase_me() returns void language plpgsql
security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from auth.users where id=auth.uid() and is_anonymous is true;
  if exists(select from auth.users where id=auth.uid()) then
    raise exception 'Only anonymous accounts can be deleted here.';
  end if;
end $$;
revoke execute on function sq_private.lock_pair(uuid,uuid),sq_private.guard_claim(),
  sq_private.safety(uuid,text),sq_private.retain_credit(),sq_private.balance(),sq_private.erase_me()
  from public,anon,authenticated;
grant execute on function sq_private.safety(uuid,text),sq_private.balance(),sq_private.erase_me() to authenticated;

create function public.sq_block(fid uuid) returns void language sql security invoker
  set search_path='' as 'select sq_private.safety($1,null)';
create function public.sq_report(fid uuid,reason text) returns void language sql security invoker
  set search_path='' as 'select sq_private.safety($1,coalesce($2,''Other''))';
create function public.sq_balance() returns bigint language sql security invoker stable
  set search_path='' as 'select sq_private.balance()';
create function public.sq_delete_me() returns void language sql security invoker
  set search_path='' as 'select sq_private.erase_me()';
revoke execute on function public.sq_block(uuid),public.sq_report(uuid,text),public.sq_balance(),public.sq_delete_me()
  from public,anon,authenticated;
grant execute on function public.sq_block(uuid),public.sq_report(uuid,text),public.sq_balance(),public.sq_delete_me()
  to authenticated;
commit;

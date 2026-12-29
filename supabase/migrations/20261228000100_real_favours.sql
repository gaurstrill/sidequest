begin;
create schema sq_private;
revoke all on schema sq_private from public, anon, authenticated;
grant usage on schema sq_private to authenticated;

create table sq_private.players (
  id uuid primary key references auth.users on delete cascade,
  nickname text not null check (length(btrim(nickname)) between 1 and 32)
);
create table public.favours (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references sq_private.players on delete cascade,
  helper uuid references sq_private.players on delete cascade,
  sender_name text not null,
  helper_name text,
  title text not null check (length(btrim(title)) between 1 and 80),
  place text check (length(btrim(place)) between 1 and 120),
  offer text not null check (length(btrim(offer)) between 1 and 120),
  counter text check (length(btrim(counter)) between 1 and 120),
  deadline timestamptz,
  phase text not null default 'sent' check (phase in
    ('sent','countered','accepted','declined','cancelled','expired','delivered','confirmed')),
  late boolean not null default false,
  redeemed boolean not null default false,
  -- The confirmed row itself is the unique IOU and credit. No incremental balance writes.
  points integer generated always as (case when phase='confirmed' then 10 else 0 end) stored,
  check (sender<>helper),
  check (not redeemed or phase='confirmed')
);
create index on public.favours(sender);
create index on public.favours(helper);
create table sq_private.invites (
  favour uuid primary key references public.favours on delete cascade,
  digest bytea not null unique,
  created_at timestamptz not null default clock_timestamp(),
  used boolean not null default false
);
alter table sq_private.players enable row level security;
alter table sq_private.invites enable row level security;
alter table public.favours enable row level security;
revoke all on public.favours, sq_private.players, sq_private.invites from public, anon, authenticated;
grant select on public.favours to authenticated;
create policy participants on public.favours for select to authenticated
  using ((select auth.uid()) in (sender,helper));

-- Only the public invoker wrappers below are exposed through the Data API.
create function sq_private.register_player(n text) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into sq_private.players values(auth.uid(),btrim(n)) on conflict do nothing;
  select nickname into result from sq_private.players where id=auth.uid();
  return result;
end $$;

create function sq_private.send_favour(t text,p text,o text,d timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  nickname text;
  fid uuid;
  code text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  -- Serialize creation per player, including simultaneous requests from multiple tabs.
  select a.nickname into nickname from sq_private.players a where id=actor for update;
  if not found then raise exception 'Choose a nickname first.'; end if;
  if (select count(*) from sq_private.invites i join public.favours f on i.favour=f.id
      where sender=actor and i.created_at>clock_timestamp()-interval '1 hour')>=10
    then raise exception 'Invite limit reached. Try again later.'; end if;
  if p is null or btrim(p)='' then raise exception 'Enter a place.'; end if;
  if d is not null and (not isfinite(d) or d<=clock_timestamp()) then raise exception 'Choose a future deadline.'; end if;
  insert into public.favours(sender,sender_name,title,place,offer,deadline)
    values(actor,nickname,btrim(t),btrim(p),btrim(o),d) returning id into fid;
  insert into sq_private.invites(favour,digest) values(fid,sha256(convert_to(code,'UTF8')));
  return code;
end $$;

-- Preview and claim deliberately share validation. Only a signed-in claim binds the helper.
create function sq_private.invite(code text, consume boolean) returns text
language plpgsql security definer set search_path='' as $$
declare
  item record;
  actor uuid:=auth.uid();
  nickname text;
begin
  select i.*, f.sender,f.sender_name,f.phase,f.deadline into item
    from sq_private.invites i join public.favours f on i.favour=f.id
    where i.digest=sha256(convert_to(code,'UTF8')) for update of f;
  if not found then raise exception 'Invalid invite.'; end if;
  if item.used then raise exception 'Invite already used.'; end if;
  if item.created_at+interval '48 hours'<=clock_timestamp() or item.deadline<=clock_timestamp()
    or item.phase='expired' then raise exception 'Invite expired.'; end if;
  if item.phase<>'sent' then raise exception 'Invite no longer available.'; end if;
  if consume then
    select a.nickname into nickname from sq_private.players a where id=actor;
    if not found then raise exception 'Choose a nickname first.'; end if;
    if actor=item.sender then raise exception 'You cannot claim your own invite.'; end if;
    update sq_private.invites set used=true where favour=item.favour and not used;
    if not found then raise exception 'Invite already used.'; end if;
    update public.favours set helper=actor,helper_name=nickname where id=item.favour;
  end if;
  return item.sender_name;
end $$;

create function sq_private.act(fid uuid, op text, proposed text) returns void
language plpgsql security definer set search_path='' as $$
declare
  f public.favours;
  actor uuid:=auth.uid();
  next_phase text;
  overdue boolean;
begin
  select * into f from public.favours where id=fid and actor in (sender,helper) for update;
  if not found then raise exception 'Favour unavailable.'; end if;
  overdue:=coalesce(f.deadline<=clock_timestamp(),false);
  if (overdue and f.phase in ('sent','countered')) or
    (f.phase='sent' and f.helper is null and exists
     (select from sq_private.invites where favour=f.id and created_at<=clock_timestamp()-interval '48 hours'))
    then raise exception 'Favour expired.'; end if;
  if op='cancel' and actor=f.sender and f.phase in ('sent','countered','accepted') then
    next_phase:='cancelled';
  elsif op='counter' and actor=f.helper and f.phase='sent' and f.counter is null
        and length(btrim(proposed)) between 1 and 120 then
    next_phase:='countered';
  elsif op in ('accept','decline') and
      ((actor=f.helper and f.phase='sent') or (actor=f.sender and f.phase='countered')) then
    next_phase:=case when op='accept' then 'accepted' else 'declined' end;
  elsif op='deliver' and actor=f.helper and f.phase='accepted' then
    next_phase:='delivered';
  elsif op='confirm' and actor=f.sender and f.phase='delivered' then
    next_phase:='confirmed';
  elsif op='redeem' and actor=f.helper and f.phase='confirmed' and not f.redeemed then
    next_phase:='confirmed';
  else raise exception 'Action unavailable for this player or status.';
  end if;
  update public.favours set phase=next_phase,
    place=case when next_phase in ('declined','confirmed','cancelled') then null else place end,
    counter=case when op='counter' then btrim(proposed) else counter end,
    offer=case when op='accept' then coalesce(counter,offer) else offer end,
    late=case when op='deliver' then overdue else late end,
    redeemed=(op='redeem') where id=fid;
end $$;

create function sq_private.refresh_player() returns text
language plpgsql security definer set search_path='' as $$
begin
  update public.favours f set phase='expired',place=null
    where auth.uid() in (sender,helper) and phase in ('sent','countered') and
      (deadline<=clock_timestamp() or (helper is null and exists
       (select from sq_private.invites where favour=f.id and created_at<=clock_timestamp()-interval '48 hours')));
  return (select nickname from sq_private.players where id=auth.uid());
end $$;

revoke execute on all functions in schema sq_private from public,anon,authenticated;
grant execute on all functions in schema sq_private to authenticated;
create function public.sq_register(nickname text) returns text language sql security invoker
  set search_path='' as 'select sq_private.register_player($1)';
create function public.sq_send(title text,place text,offer text,deadline timestamptz) returns text
  language sql security invoker set search_path='' as 'select sq_private.send_favour($1,$2,$3,$4)';
create function public.sq_claim(code text) returns text language sql security invoker
  set search_path='' as 'select sq_private.invite($1,true)';
create function public.sq_act(fid uuid,op text,proposed text default null) returns void
  language sql security invoker set search_path='' as 'select sq_private.act($1,$2,$3)';
create function public.sq_refresh() returns text language sql security invoker
  set search_path='' as 'select sq_private.refresh_player()';
-- A public preview never accepts a consume flag and returns only a nickname.
create function sq_private.preview(code text) returns text language sql security definer
  set search_path='' as 'select sq_private.invite($1,false)';
revoke execute on function sq_private.preview(text) from public;
grant usage on schema sq_private to anon;
grant execute on function sq_private.preview(text) to anon,authenticated;
create function public.sq_preview(code text) returns text language sql security invoker
  set search_path='' as 'select sq_private.preview($1)';
revoke execute on function public.sq_register(text),public.sq_send(text,text,text,timestamptz),
  public.sq_claim(text),public.sq_act(uuid,text,text),public.sq_refresh(),public.sq_preview(text)
  from public,anon,authenticated;
grant execute on function public.sq_register(text),public.sq_send(text,text,text,timestamptz),
  public.sq_claim(text),public.sq_act(uuid,text,text),public.sq_refresh() to authenticated;
grant execute on function public.sq_preview(text) to anon,authenticated;
commit;

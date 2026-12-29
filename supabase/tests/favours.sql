-- Execute on a disposable migrated database as postgres. No real users or keys.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');

create function pg_temp.denied(statement text,expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if position(expected in sqlerrm)>0 then return; end if;
    raise;
  end;
  raise exception 'Unexpected success';
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_register('Sender');
select set_config('test.token',sq_send('Coffee','Cafe','Cake',null),true);
select set_config('test.id',id::text,true) from favours;
select pg_temp.denied('select sq_claim(current_setting(''test.token''))','your own');
select pg_temp.denied('select * from sq_private.invites','permission denied');
select pg_temp.denied('select * from sq_private.players','permission denied');
set local role anon;
do $$begin
  for i in 1..2 loop
    assert sq_preview(current_setting('test.token'))='Sender';
  end loop;
end$$;
select pg_temp.denied('select * from favours','permission denied');
select pg_temp.denied('select sq_claim(current_setting(''test.token''))','permission denied');
select pg_temp.denied('select sq_preview(''unknown'')','Invalid invite');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select sq_register('Helper');
do $$begin assert not exists(select from favours); end$$;
select sq_claim(current_setting('test.token'));
select pg_temp.denied('select sq_claim(current_setting(''test.token''))','already used');
select pg_temp.denied('update favours set redeemed=true','permission denied');
select pg_temp.denied('update favours set phase=''confirmed''','permission denied');
select pg_temp.denied('insert into favours default values','permission denied');
select pg_temp.denied('delete from favours','permission denied');
select sq_act(id,'counter','Tea') from favours;
select pg_temp.denied('select sq_act(id,''accept'') from favours','Action unavailable');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_act(id,'accept') from favours;
reset role;
update favours set deadline=now()-interval '1 hour' where id=current_setting('test.id')::uuid;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select sq_act(id,'deliver') from favours;
select pg_temp.denied('select sq_act(id,''confirm'') from favours','Action unavailable');
do $$begin assert (select points=0 and late and offer='Tea' from favours); end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select sq_register('Third');
do $$begin assert not exists(select from favours); end$$;
select pg_temp.denied('select sq_act(current_setting(''test.id'')::uuid,''confirm'')','unavailable');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_act(id,'confirm') from favours;
select pg_temp.denied('select sq_act(id,''confirm'') from favours','Action unavailable');
select pg_temp.denied('select sq_act(id,''redeem'') from favours','Action unavailable');
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select sq_act(id,'redeem') from favours;
select pg_temp.denied('select sq_act(id,''redeem'') from favours','Action unavailable');
do $$begin assert (select redeemed and points=10 and place is null from favours); end$$;
select set_config('test.expired',sq_send('Test','Cafe','Tea',null),true);
reset role;
update sq_private.invites set created_at=now()-interval '48 hours' where not used;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select pg_temp.denied('select sq_claim(current_setting(''test.expired''))','expired');
select pg_temp.denied('select sq_claim(''made-up'')','Invalid invite');
do $$begin for i in 1..10 loop perform sq_send('Test','Cafe','Tea',null); end loop; end$$;
select pg_temp.denied('select sq_send(''Test'',''Cafe'',''Tea'',null)','limit reached');
rollback;

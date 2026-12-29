begin;
insert into auth.users(id,is_anonymous) values
 ('00000000-0000-4000-8000-000000000001',true),
 ('00000000-0000-4000-8000-000000000002',true),
 ('00000000-0000-4000-8000-000000000003',true);
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_register('River');
select set_config('test.link',sq_send('Test','Cafe','Tea',null),true);
select set_config('test.fid',id::text,true) from favours;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select sq_register('Sky');
select sq_claim(current_setting('test.link'));
select sq_act(id,'accept') from favours;
select sq_act(id,'deliver') from favours;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select sq_register('Third');
do $$begin
  begin
    perform sq_report(current_setting('test.fid')::uuid,'Spam');
    raise exception 'Third party reported';
  exception when others then if sqlerrm<>'Participant unavailable.' then raise; end if; end;
  begin
    perform sq_block(current_setting('test.fid')::uuid);
    raise exception 'Third party blocked';
  exception when others then if sqlerrm<>'Participant unavailable.' then raise; end if; end;
end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_act(id,'confirm') from favours;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
select sq_report(id,'Spam') from favours;
select sq_report(id,'Spam') from favours;
select sq_block(id) from favours;
reset role;
do $$begin assert (select count(*)=1 from sq_private.reports); end$$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select set_config('test.link',sq_send('Second','Park','Juice',null),true);
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$begin
  begin
    perform sq_claim(current_setting('test.link'));
    raise exception 'Blocked claim succeeded';
  exception when others then if sqlerrm not like '%because of a block%' then raise; end if; end;
  assert sq_balance()=10;
end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select sq_claim(current_setting('test.link'));
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select sq_delete_me();
reset role;
do $$begin
  assert not exists(select from auth.users where id=auth.uid());
  assert not exists(select from sq_private.reports);
  assert not exists(select from sq_private.blocks);
  assert not exists(select from sq_private.invites where favour=current_setting('test.fid')::uuid);
end$$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$begin assert sq_balance()=10; assert not exists(select from favours); end$$;
rollback;

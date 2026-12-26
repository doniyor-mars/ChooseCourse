begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='018' and checksum='157d2098a47f98f5e6f287d8b44a53afc972c83b29251239424117e3ce46d756')
    or exists(select from cc.migrations where version='019') then
   raise exception 'Unexpected migration order: 019';
 end if;
end $$;
create table claims(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references profiles,
 center_id uuid references centers,name text not null check(length(trim(name)) between 2 and 160),proof text not null check(length(trim(proof)) between 5 and 2000),
 status text not null default 'pending' check(status in ('pending','verified','rejected','suspended')),reason text,created_at timestamptz default now());
create unique index one_center_claim on claims(user_id,center_id) where status in ('pending','verified') and center_id is not null;
create unique index one_request on claims(user_id,lower(name)) where status='pending';
alter table claims enable row level security;
revoke all on claims from public,anon,authenticated;
grant select,insert(center_id,name,proof) on claims to authenticated;
create policy my_claims on claims for select using(user_id=auth.uid() or cc.has_role('admin'));
create policy new_claim on claims for insert to authenticated with check(cc.has_role('student','owner') and user_id=auth.uid() and (center_id is null or exists(select from centers where id=center_id)));
create trigger audit after insert or update on claims for each row execute function cc.audit();
create function decide_claim(request_id uuid,decision text,commentary text) returns void language plpgsql security definer set search_path='' as $$
declare c public.claims;cid uuid;
begin
 if not cc.has_role('admin') or decision not in ('verified','rejected','suspended') or coalesce(length(trim(commentary)),0)<2 then raise exception 'Access denied';end if;
 select * into strict c from public.claims where id=request_id for update;
 if c.user_id=auth.uid() then raise exception 'Access denied';end if;
 cid=c.center_id;
 if decision='verified' and c.status in ('pending','suspended') then
 perform 1 from public.profiles where id=c.user_id and role in ('student','owner') for update;
 if not found then raise exception 'Invalid applicant role';end if;
 if cid is null then insert into public.centers(name,verification,publication) values(c.name,'verified','draft') returning id into cid;
 else
   perform 1 from public.centers where id=cid and verification='verified' for update;
   if not found then raise exception 'Center unavailable';end if;
 end if;
 insert into public.center_members(center_id,user_id) values(cid,c.user_id) on conflict do nothing;
 update public.profiles set role='owner' where id=c.user_id and role='student';
 elsif decision='suspended' and c.status='verified' then
 -- Membership suspension must not suspend other owners or the entire center.
 delete from public.center_members where center_id=cid and user_id=c.user_id;
 elsif decision<>'rejected' or c.status<>'pending' then raise exception 'Invalid decision';end if;
 update public.claims set status=decision,reason=commentary,center_id=cid where id=c.id;
 insert into public.notifications(user_id,body) values(c.user_id,left(c.name||' · '||decision||' · '||commentary,600));
end $$;
revoke execute on function decide_claim from public,anon;
grant execute on function decide_claim to authenticated;

insert into cc.migrations(version,checksum) values ('019','958ffb8123d0df334c58b4b32bc368d7c36f3d2a4ef376448296935a35e5c4a5');
commit;

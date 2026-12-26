begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='019' and checksum='958ffb8123d0df334c58b4b32bc368d7c36f3d2a4ef376448296935a35e5c4a5')
    or exists(select from cc.migrations where version='020') then
   raise exception 'Unexpected migration order: 020';
 end if;
end $$;
create table applications(
 id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references profiles,
 center_id uuid not null references centers,course_id uuid not null references courses,branch_id uuid references branches,
 kind text not null check(kind in ('enroll','trial','contact')),name text not null check(length(trim(name)) between 2 and 80),
 phone text not null check(phone~'^\+998[0-9]{9}$'),preferred text check(length(preferred)<=100),note text check(length(note)<=1000),
 consent boolean not null check(consent),status text not null default 'new' check(status in ('new','seen','processing','contacted','trial','enrolled','cancelled','rejected')),
 created_at timestamptz not null default now());
create table application_events(id uuid primary key default gen_random_uuid(),application_id uuid not null references applications,status text not null,created_at timestamptz default clock_timestamp());
alter table applications enable row level security;
alter table application_events enable row level security;
revoke all on applications,application_events from public,anon,authenticated;
grant select on applications,application_events to authenticated;
grant insert(center_id,course_id,branch_id,kind,name,phone,preferred,note,consent),update(status) on applications to authenticated;
create policy applicants on applications for select using(user_id=auth.uid() or cc.owns(center_id) or cc.has_role('admin'));
create policy apply on applications for insert with check(user_id=auth.uid());
create policy manage_application on applications for update using(cc.owns(center_id) or cc.has_role('admin') or (user_id=auth.uid() and status not in ('enrolled','rejected','cancelled'))) with check(cc.owns(center_id) or cc.has_role('admin') or (user_id=auth.uid() and status='cancelled'));
create policy see_events on application_events for select using(exists(select from applications a where a.id=application_id));
create index application_owner on applications(center_id,created_at);
create index application_student on applications(user_id,created_at);
create function cc.validate_form() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if (select count(*) from public.applications where user_id=auth.uid() and created_at>now()-interval '1 hour')>=5 or
 exists(select from public.applications where user_id=auth.uid() and course_id=new.course_id and kind=new.kind and created_at>now()-interval '10 minutes') then raise exception 'Rate limit exceeded';end if;
 if not exists(select from public.courses c join public.centers z on z.id=c.center_id
 where c.id=new.course_id and c.center_id=new.center_id and c.publication='published' and z.publication='published' and z.verification='verified' and cc.visible_course(c.id)
 and (c.branch_id is null or c.branch_id=new.branch_id) and (new.kind<>'trial' or c.trial is true)
 and (new.branch_id is null or exists(select from public.branches b where b.center_id=z.id and b.id=new.branch_id and cc.visible_branch(b.id)))) then raise exception 'Invalid course';end if;
 return new;
end $$;
create trigger validate_application before insert on applications for each row execute function cc.validate_form();
create function cc.notify_application() returns trigger language plpgsql security definer set search_path='' as $$
declare msg text;
begin
 if tg_op='UPDATE' and old.status=new.status then return null;end if;
 msg=left((select title from public.courses where id=new.course_id),300)||' · '||new.status;
 insert into public.application_events(application_id,status) values(new.id,new.status);
 insert into public.notifications(user_id,body) values(new.user_id,msg);
 insert into public.notifications(user_id,body) select user_id,msg from public.center_members where center_id=new.center_id;
 return new;
end $$;
create trigger notify_application after insert or update on applications for each row execute function cc.notify_application();
create trigger audit after insert or update on applications for each row execute function cc.audit();
revoke all on function cc.validate_form() from public,anon,authenticated;
revoke all on function cc.notify_application() from public,anon,authenticated;
insert into cc.migrations(version,checksum) values ('020','e95580d408605efc4ec8ce024c2747e83439d8b8cfd93b04877027c08fd361f9');
commit;

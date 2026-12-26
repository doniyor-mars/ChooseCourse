begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='016' and checksum='c8b9a62b674c86d4b0fe1721cac6aa792ed80713fba187922e82a902b7bf446c')
    or exists(select from cc.migrations where version='017') then
   raise exception 'Unexpected migration order: 017';
 end if;
end $$;
create table notifications(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,
 body text not null check(length(body) between 1 and 600),seen boolean not null default false,created_at timestamptz default now());
create table audit_log(id uuid primary key default gen_random_uuid(),actor uuid,entity text,operation text,record_id text,previous jsonb,current_value jsonb,created_at timestamptz default now());
create table settings(id integer primary key check(id=1),fresh_days integer not null default 30,stale_days integer not null default 90,check(fresh_days>0 and stale_days>fresh_days));
insert into settings(id) values (1);
create table course_views(id uuid primary key default gen_random_uuid(),course_id uuid not null references courses on delete cascade,created_at timestamptz default now());
alter table notifications enable row level security;
alter table audit_log enable row level security;
alter table settings enable row level security;
alter table course_views enable row level security;
revoke all on notifications,audit_log,settings,course_views from public,anon,authenticated;
grant select,update(seen),insert(user_id,body) on notifications to authenticated;
grant select on audit_log,search_log,course_views to authenticated;
grant select on settings to authenticated,anon;
grant update(fresh_days,stale_days) on settings to authenticated;
grant insert(course_id) on course_views to authenticated,anon;
grant insert(query,results_count) on search_log to authenticated,anon;
create policy my_notifications on notifications for select using(user_id=auth.uid() or cc.has_role('admin'));
create policy send_notifications on notifications for insert with check(cc.has_role('admin'));
create policy read_notifications on notifications for update using(user_id=auth.uid());
create policy audit_admin on audit_log for select using(cc.has_role('admin'));
create policy public_settings on settings for select using(true);
create policy edit_settings on settings for update using(cc.has_role('admin'));
create policy search_admin on search_log for select using(cc.has_role('admin'));
create policy record_view on course_views for insert with check(exists(select from courses c where c.id=course_id));
create policy view_stats on course_views for select using(cc.has_role('admin') or exists(select from courses c where c.id=course_id and cc.owns(c.center_id)));
create function cc.audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_log(actor,entity,operation,record_id,previous,current_value)
 values(auth.uid(),tg_table_name,tg_op,coalesce(new.id::text,old.id::text),
 case when tg_table_name in ('courses','centers','branches','categories','districts','settings') then to_jsonb(old) end,
 case when tg_table_name in ('courses','centers','branches','categories','districts','settings') then to_jsonb(new) end);
 return null;
end $$;
do $$ declare tbl text;begin
 foreach tbl in array array['profiles','centers','branches','courses','categories','districts','feedback','reports','settings','center_members'] loop
 execute format('create trigger audit after insert or update or delete on public.%I for each row execute function cc.audit()',tbl);
 end loop;
end $$;
create index views_date on course_views(course_id,created_at);
create index search_date on search_log(created_at);
create index notices_user on notifications(user_id,created_at);
revoke all on function cc.audit() from public,anon,authenticated;
insert into cc.migrations(version,checksum) values ('017','8fdbfa6e693b5cd2b4b347ad5430cace33c7c9238b4d904d2ffebdca61aa2b62');
commit;

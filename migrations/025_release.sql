begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='021' and checksum='dfb0479e5245bb680f5d55f2c25259bc3d60b3d7760de51c1436bd87caf5b3ec')
    or exists(select from cc.migrations where version='025') then
   raise exception 'Unexpected migration order: 025';
 end if;
end $$;
-- Keep the original anonymous search log write path bounded.
drop policy "insert search_log" on search_log;
create policy log_search on search_log for insert to anon,authenticated with check(
 length(trim(query)) between 1 and 120 and results_count>=0 and query !~ '@|([0-9][ ().-]*){7}');
-- Bound repeated identical searches without storing user or network identifiers.
create function cc.limit_repeated_search() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if length(trim(new.query)) between 1 and 120 then
  perform pg_advisory_xact_lock(43818002,hashtext(lower(trim(new.query))));
  if exists(select from public.search_log where created_at>statement_timestamp()-interval '1 minute'
      and lower(trim(query))=lower(trim(new.query)) offset 59) then
   raise exception 'Rate limit exceeded';
  end if;
 end if;
 return new;
end $$;
revoke all on function cc.limit_repeated_search() from public,anon,authenticated;
create trigger limit_repeated_search before insert on search_log for each row execute function cc.limit_repeated_search();

create table refresh_queue(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references courses on delete cascade,
 source_url text,created_at timestamptz default now(),finished_at timestamptz);
create unique index refresh_once on refresh_queue(course_id) where finished_at is null;
alter table refresh_queue enable row level security;
revoke all on refresh_queue from public,anon,authenticated;
grant select,update(finished_at) on refresh_queue to authenticated;
create policy refresh_admin on refresh_queue for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
create function queue_price_checks() returns integer language plpgsql security definer set search_path='' as $$
declare count_rows int;
begin
 insert into public.refresh_queue(course_id,source_url)
 select c.id,coalesce(c.price_source,c.provenance->>'url') from public.courses c cross join public.settings s
 where cc.visible_course(c.id) and (c.price_checked_at is null or c.price_checked_at<current_date-s.fresh_days)
 on conflict do nothing;
 get diagnostics count_rows = row_count;
 return count_rows;
end $$;
revoke all on function queue_price_checks from public,anon,authenticated;
create function cc.finish_check() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.price_checked_at is distinct from old.price_checked_at and new.price_checked_at>=current_date then
 update public.refresh_queue set finished_at=now() where course_id=new.id and finished_at is null; end if;return new;
end $$;
create trigger finish_check after update on courses for each row execute function cc.finish_check();
create index feedback_public on feedback(center_id,status);
create index membership_users on center_members(user_id);
create index submissions_timeline on application_events(application_id,created_at);
revoke all on function cc.finish_check() from public,anon,authenticated;
insert into cc.migrations(version,checksum) values ('025','d962182bc330a0612cadece38fb33f809064c2ab3fffcba1c38e047c1b5fe060');
commit;

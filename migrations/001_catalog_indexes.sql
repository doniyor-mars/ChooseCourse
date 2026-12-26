-- Baseline ACL reset and additional foreign key indexes.
begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
create schema if not exists cc;
revoke all on schema cc from public,anon,authenticated;
create table if not exists cc.migrations(
 version text primary key, checksum text not null check(length(checksum)=64),
 applied_at timestamptz not null default clock_timestamp());
alter table cc.migrations enable row level security;
revoke all on cc.migrations from public,anon,authenticated;
do $$ begin
 if exists(select from cc.migrations) then raise exception 'Migration history already exists'; end if;
 if exists(select from pg_tables where schemaname='public' and not rowsecurity
    and tablename in ('categories','districts','centers','branches','courses','reviews','search_log'))
 then raise exception 'Baseline RLS required';end if;
 if exists(select from pg_policies where schemaname='public' and tablename in ('categories','districts','centers','branches','courses','reviews','search_log')
 and policyname <> case when tablename='search_log' then 'insert search_log' else 'read '||tablename end)
 then raise exception 'Unexpected baseline policies';end if;
end $$;
revoke all on public.categories,public.districts,public.centers,public.branches,
 public.courses,public.reviews,public.search_log from public,anon,authenticated;
revoke all on sequence public.categories_id_seq,public.districts_id_seq,public.search_log_id_seq from public,anon,authenticated;
grant select on public.categories,public.districts,public.centers,public.branches,public.courses,public.reviews to anon,authenticated;
grant insert(query,results_count) on public.search_log to anon,authenticated;
grant usage on sequence public.search_log_id_seq to anon,authenticated;
drop policy "insert search_log" on public.search_log;
create policy "insert search_log" on public.search_log for insert to anon,authenticated
 with check(length(trim(query)) between 1 and 120 and results_count>=0 and query !~ '@|([0-9][ ().-]*){7}');

create index if not exists idx_courses_branch on public.courses(branch_id);
create index if not exists idx_categories_parent on public.categories(parent_id);

insert into cc.migrations(version,checksum) values ('001','62859abb9fffe86581f1dc6f9b72400e4bd5dd839efb958e04abb6a65bdf45c7');
commit;

-- Run with psql using a trusted read-only session or Supabase SQL Editor.
begin read only;
set local statement_timeout = '15s';
select version,checksum,applied_at from cc.migrations order by version;
select n.nspname,c.relname,c.relrowsecurity,
 (select count(*) from pg_policy p where p.polrelid=c.oid) as policies,
 (select count(*) from pg_index i where i.indrelid=c.oid and i.indisvalid) as valid_indexes,
 (select count(*) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal) as triggers
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('cc','public','storage') and c.relkind in ('r','p') order by 1,2;
select conrelid::regclass,conname,confrelid::regclass,convalidated
 from pg_constraint where contype='f' and connamespace in ('cc'::regnamespace,'public'::regnamespace)
 order by 1,2;
select schemaname,tablename,policyname,cmd,roles from pg_policies
 where schemaname in ('cc','public','storage') order by 1,2,3;
select p.oid::regprocedure, p.prosecdef,
 has_function_privilege('anon',p.oid,'execute') as anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') as user_execute,
 has_function_privilege('service_role',p.oid,'execute') as server_execute
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','cc') and (p.prosecdef or p.proname in ('ai_candidates','reserve_otp'))
 order by 1;
select id,public,file_size_limit,allowed_mime_types from storage.buckets order by id;
select (select count(*) from public.courses) courses,
 (select count(*) from public.centers) centers,(select count(*) from public.branches) branches;
rollback;

begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='012' and checksum='88a0874ec3b033ce4671945d3cb5e476620545aab32c2271b25a78166d235b05')
    or exists(select from cc.migrations where version='013') then
   raise exception 'Unexpected migration order: 013';
 end if;
end $$;
create table user_library(
 id uuid primary key default auth.uid() references profiles on delete cascade,
 history jsonb not null default '[]' check(jsonb_typeof(history)='array' and jsonb_array_length(history)<=12),
 favorites jsonb not null default '[]' check(jsonb_typeof(favorites)='array' and jsonb_array_length(favorites)<=500),
 comparison jsonb not null default '[]' check(jsonb_typeof(comparison)='array' and jsonb_array_length(comparison)<=4),
 check(pg_column_size(history)+pg_column_size(favorites)+pg_column_size(comparison)<180000));
alter table user_library enable row level security;
create policy own_library on user_library for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
revoke all on user_library from public,anon,authenticated;
grant select,insert,update,delete on user_library to authenticated;
do $$ begin
 if not (select relrowsecurity from pg_class where oid='storage.objects'::regclass)
 or exists(select from pg_policies where schemaname='storage' and tablename='objects' and permissive='PERMISSIVE')
 then raise exception 'Review Storage RLS before installing ChooseCourse';end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('avatars','avatars',false,2097152,array['image/jpeg','image/png','image/webp']),
('center-media','center-media',true,5242880,array['image/webp']);
create policy my_avatar on storage.objects for all to authenticated using(
 bucket_id='avatars' and split_part(name,'/',1)=auth.uid()::text)
 with check(bucket_id='avatars' and split_part(name,'/',1)=auth.uid()::text and name~'^[^/]+/[a-zA-Z0-9_-]+\.(jpg|png|webp)$');

insert into cc.migrations(version,checksum) values ('013','bd7ac8fee14e03b890c08988da94bdd624c1f406c975a4f470357da66f0c0393');
commit;

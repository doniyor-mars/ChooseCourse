begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='037' and checksum='45b5f5f2d2e68e449be9772b599c7b2d82ee2ee9e1e76fcb514979a68d7395ee') or exists(select from cc.migrations where version='038') then raise exception 'Unexpected migration order'; end if;
end $$;
-- A single insert-only upload capability, bound to one center and an unguessable filename.
-- No overwrite, list, update or delete. Absolute expiry even on a later restore.
create policy cc_goethe_once on storage.objects for insert to anon with check (
 now() < timestamptz '2026-12-24 18:57:00+00'
 and bucket_id='center-media'
 and name ~ '^[a-f0-9-]{36}/[a-f0-9]{64}\.webp$'
 and encode(sha256(convert_to(split_part(name,'/',2),'UTF8')),'hex')='8706680784fcb77bb865fbfdd927506e4dbe996fef6b0c57ac0c4f06cd2876cc'
 and exists(select from public.centers z where z.id::text=split_part(name,'/',1) and z.official_source='https://www.goethe.de/ins/uz/ru/spr/kur.html')
);
insert into cc.migrations(version,checksum) values ('038','abdad3f0bcbff3bea08fd2fb49d8c670c7d9ad32f964ef04b385c0b64a7ab413');
commit;

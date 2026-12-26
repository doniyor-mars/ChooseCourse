begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='038' and checksum='abdad3f0bcbff3bea08fd2fb49d8c670c7d9ad32f964ef04b385c0b64a7ab413') or exists(select from cc.migrations where version='039') then raise exception 'Unexpected migration order'; end if;
end $$;
-- Both relations have a name. Match the object prefix against the public center ID.
alter policy cc_goethe_once on storage.objects with check (
 now() < timestamptz '2026-12-24 18:57:00+00'
 and bucket_id='center-media'
 and name ~ '^[a-f0-9-]{36}/[a-f0-9]{64}\.webp$'
 and encode(sha256(convert_to(split_part(name,'/',2),'UTF8')),'hex')='8706680784fcb77bb865fbfdd927506e4dbe996fef6b0c57ac0c4f06cd2876cc'
 and exists(select from public.centers z where z.id::text=split_part(objects.name,'/',1) and z.official_source='https://www.goethe.de/ins/uz/ru/spr/kur.html')
);

insert into cc.migrations(version,checksum) values ('039','8fb2e314fdc7cc9656e2db341c59f1a4017396b08f3736bf3de38106cd08aa73');
commit;

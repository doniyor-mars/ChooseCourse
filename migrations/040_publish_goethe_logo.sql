begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='039' and checksum='8fb2e314fdc7cc9656e2db341c59f1a4017396b08f3736bf3de38106cd08aa73') or exists(select from cc.migrations where version='040') then raise exception 'Unexpected migration order'; end if;
end $$;
drop policy cc_goethe_once on storage.objects;
-- © Goethe-Institut e.V., 2021. CC BY-SA 4.0. Resized and converted to WebP.
update public.centers z set
 logo='https://jasiixmhdbrarmevkkrb.supabase.co/storage/v1/object/public/center-media/'||o.name,
 provenance=coalesce(z.provenance,'{}')||jsonb_build_object('logo',jsonb_build_object(
 'source','https://commons.wikimedia.org/wiki/File:Logo_Goethe-Institut.png',
 'author','Goethe-Institut e.V.','license','https://creativecommons.org/licenses/by-sa/4.0/',
 'changes','PNG 5046x2362 to WebP 640x300','checked','2026-12-24',
 'sha256','ca5a774f82681ac6359784641dbff4ef55f6d8b1175bbb44bf04d029d748b1a0'))
 from storage.objects o
 where o.bucket_id='center-media' and z.official_source='https://www.goethe.de/ins/uz/ru/spr/kur.html'
 and z.logo is null and z.id::text=split_part(o.name,'/',1)
 and encode(sha256(convert_to(split_part(o.name,'/',2),'UTF8')),'hex')='8706680784fcb77bb865fbfdd927506e4dbe996fef6b0c57ac0c4f06cd2876cc';
insert into cc.migrations(version,checksum) values ('040','3be2499ad85430cca1bfd4c41b4f5c769718aad64cda98e5e4c47512b70bb95c');
commit;

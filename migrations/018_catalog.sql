begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='017' and checksum='8fdbfa6e693b5cd2b4b347ad5430cace33c7c9238b4d904d2ffebdca61aa2b62')
    or exists(select from cc.migrations where version='018') then
   raise exception 'Unexpected migration order: 018';
 end if;
end $$;
-- The approved baseline contains only districts. Stop on unexpected catalog writes.
lock table public.categories, public.districts, public.centers, public.branches, public.courses in access exclusive mode;
do $$ begin
 if exists(select from pg_policies p where p.schemaname='public' and p.tablename in ('centers','branches','courses','categories','districts')
     and p.policyname='read '||p.tablename and (p.cmd<>'SELECT' or p.roles<>array['public']::name[] or p.qual not in ('true','false') or p.qual is null))
 then raise exception 'Unexpected catalog visibility; review before conversion';end if;
 if exists(select from pg_policies where schemaname='public' and tablename='centers' and policyname='read centers' and qual='true')
 and exists(select from public.centers) then
   raise exception 'Catalog changed after snapshot. Review center verification before conversion';
 end if;
end $$;
alter table centers add logo text, add gallery text[],add email text,add verification text not null default 'pending' check(verification in ('pending','verified','rejected','suspended'));
alter table branches add hours text,add contacts text, add constraint coordinates check((lat is null and lon is null) or (lat is not null and lon is not null and lat between -90 and 90 and lon between -180 and 180));
alter table courses add description text,add program text,add payment_period text,add schedule text,add teaching_language text,add level text,add trial boolean,add certificate boolean,add teachers text,add seats integer check(seats>=0),
 add constraint price_bounds check(price_min>=0 and price_max>=0 and price_min<=price_max);
create or replace function cc.owns(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select cc.has_role('owner') and exists(select from public.center_members m join public.centers c on m.center_id=c.id where c.id=cid and m.user_id=auth.uid() and c.verification='verified')
$$;
alter table districts add publication text not null default 'draft' check(publication in ('published','draft','archived')),add translations jsonb default '{}', add provenance jsonb;
update public.districts set publication='published'
 where exists(select from pg_policies where schemaname='public' and tablename='districts' and policyname='read districts' and qual='true');
drop policy "read districts" on districts;
create policy catalog_view on districts for select using((publication='published') or cc.has_role('admin'));
create policy catalog_manage on districts for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke select on districts from anon,authenticated;
grant select(id,publication,translations,city,name) on districts to anon,authenticated;
grant insert,update,delete on districts to authenticated;


alter table categories add publication text not null default 'draft' check(publication in ('published','draft','archived')),add translations jsonb default '{}', add provenance jsonb;
update public.categories set publication='published'
 where exists(select from pg_policies where schemaname='public' and tablename='categories' and policyname='read categories' and qual='true');
drop policy "read categories" on categories;
create policy catalog_view on categories for select using((publication='published') or cc.has_role('admin'));
create policy catalog_manage on categories for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke select on categories from anon,authenticated;
grant select(id,publication,translations,parent_id,name,slug) on categories to anon,authenticated;
grant insert,update,delete on categories to authenticated;


alter table centers add publication text not null default 'draft' check(publication in ('published','draft','archived')),add translations jsonb default '{}', add provenance jsonb;
update public.centers set publication='published'
 where exists(select from pg_policies where schemaname='public' and tablename='centers' and policyname='read centers' and qual='true');
drop policy "read centers" on centers;
create policy catalog_view on centers for select using((publication='published' and verification='verified') or cc.has_role('admin') or cc.owns(id));
create policy catalog_manage on centers for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke select on centers from anon,authenticated;
grant select(id,publication,translations,name,description,logo,gallery,phone,telegram,instagram,website,email,verification,created_at) on centers to anon,authenticated;
grant insert,update,delete on centers to authenticated;
create policy owner_edit on centers for update to authenticated using(cc.owns(id)) with check(cc.owns(id));

alter table branches add publication text not null default 'draft' check(publication in ('published','draft','archived')),add translations jsonb default '{}', add provenance jsonb;
create function cc.visible_branch(bid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.branches b join public.centers z on z.id=b.center_id
 where b.id=bid and b.publication='published' and z.publication='published' and z.verification='verified'
 and (b.district_id is null or exists(select from public.districts d where d.id=b.district_id and d.city=b.city and d.publication='published')))
$$;
update public.branches set publication='published'
 where exists(select from pg_policies where schemaname='public' and tablename='branches' and policyname='read branches' and qual='true');
drop policy "read branches" on branches;
create policy catalog_view on branches for select using(cc.visible_branch(id) or cc.has_role('admin') or cc.owns(center_id));
create policy catalog_manage on branches for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke select on branches from anon,authenticated;
grant select(id,publication,translations,center_id,city,district_id,address,lat,lon,phone,hours,contacts,rating,rating_count,rating_source,rating_checked_at) on branches to anon,authenticated;
grant insert,update,delete on branches to authenticated;
create policy owner_edit on branches for update to authenticated using(cc.owns(center_id)) with check(cc.owns(center_id));
create policy owner_add on branches for insert to authenticated with check(cc.owns(center_id));
alter table courses add publication text not null default 'draft' check(publication in ('published','draft','archived')),add translations jsonb default '{}', add provenance jsonb;
create function cc.visible_course(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.courses c join public.centers z on z.id=c.center_id
 where c.id=cid and c.publication='published' and z.publication='published' and z.verification='verified'
 and (c.branch_id is null or exists(select from public.branches b where b.id=c.branch_id and b.center_id=c.center_id and cc.visible_branch(b.id)))
 and (c.category_id is null or exists(select from public.categories a where a.id=c.category_id and a.publication='published')))
$$;
update public.courses set publication='published'
 where exists(select from pg_policies where schemaname='public' and tablename='courses' and policyname='read courses' and qual='true');
drop policy "read courses" on courses;
create policy catalog_view on courses for select using(cc.visible_course(id) or cc.has_role('admin') or cc.owns(center_id));
create policy catalog_manage on courses for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke select on courses from anon,authenticated;
grant select(id,publication,translations,center_id,branch_id,category_id,title,description,program,price_min,price_max,price_currency,payment_period,price_status,price_source,price_checked_at,duration_text,schedule,format,age_group,teaching_language,level,trial,certificate,teachers,seats) on courses to anon,authenticated;
grant insert,update,delete on courses to authenticated;
create policy owner_edit on courses for update to authenticated using(cc.owns(center_id)) with check(cc.owns(center_id));
create policy owner_add on courses for insert to authenticated with check(cc.owns(center_id));
grant usage on sequence categories_id_seq,districts_id_seq to authenticated;
drop policy "read reviews" on reviews;
create policy visible_reviews on reviews for select using(exists(select from centers z where z.id=center_id and z.publication='published' and z.verification='verified') or cc.has_role('admin'));
alter policy view_feedback on feedback using(
 (status='published' and exists(select from centers z where z.id=center_id and z.publication='published' and z.verification='verified'))
 or user_id=auth.uid() or cc.has_role('admin','moderator'));
alter policy write_feedback on feedback with check(user_id=auth.uid() and not cc.owns(center_id)
 and exists(select from centers z where z.id=center_id and z.publication='published' and z.verification='verified'));
alter policy record_view on course_views with check(cc.visible_course(course_id));

create function cc.guard_catalog() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
 if old.id<>new.id then raise exception 'Immutable identifier'; end if;
 if tg_table_name in ('branches','courses') and to_jsonb(old)->>'center_id'<>to_jsonb(new)->>'center_id' then raise exception 'Immutable center';end if;
 end if;
 if auth.uid() is not null and not cc.has_role('admin') then
 if (tg_op='INSERT' and new.publication<>'draft') or
    (tg_op='UPDATE' and (new.publication<>old.publication or old.publication='archived')) then
    raise exception 'Access denied';
 end if;
 if new.translations is distinct from old.translations and tg_op='UPDATE' then raise exception 'Access denied';end if;
 if tg_op='INSERT' and new.translations is distinct from '{}'::jsonb then raise exception 'Access denied';end if;
 new.publication='draft';
 if tg_table_name='centers' then
 if new.created_at is distinct from old.created_at or new.verification is distinct from old.verification then raise exception 'Access denied'; end if;
 elsif tg_table_name='branches' then
 if new.source_url is distinct from old.source_url or row(new.rating,new.rating_count,new.rating_source,new.rating_checked_at) is distinct from row(old.rating,old.rating_count,old.rating_source,old.rating_checked_at) then raise exception 'Access denied'; end if;
 elsif tg_table_name='courses' then
 if tg_op='INSERT' then
   if new.price_checked_at is not null or new.extra<>'{}'::jsonb then raise exception 'Access denied'; end if;
   new.price_status='center_claimed';
 else
   if new.price_checked_at is distinct from old.price_checked_at or new.extra is distinct from old.extra then raise exception 'Access denied';end if;
   if row(new.price_min,new.price_max,new.price_currency,new.payment_period,new.price_source) is distinct from
      row(old.price_min,old.price_max,old.price_currency,old.payment_period,old.price_source) then
     new.price_status='center_claimed'; new.price_checked_at=null;
   else new.price_status=old.price_status; end if;
 end if;
 end if;
 if new.provenance is distinct from old.provenance then raise exception 'Access denied';end if;
 end if;
 if tg_table_name='branches' then
 if new.district_id is not null and not exists(select from public.districts where id=new.district_id and city=new.city) then raise exception 'Invalid district';end if;
 elsif tg_table_name='courses' then
 if new.branch_id is not null and not exists(select from public.branches where id=new.branch_id and center_id=new.center_id) then raise exception 'Invalid branch';end if;
 elsif tg_table_name='categories' then
 if exists(with recursive chain as (select id,parent_id from public.categories where id=new.parent_id union select a.id,a.parent_id from public.categories a join chain on a.id=chain.parent_id) select from chain where id=new.id) or new.id=new.parent_id then raise exception 'Cycle';end if;
 elsif tg_table_name='districts' and tg_op='UPDATE' then
 if old.city<>new.city and exists(select from public.branches where district_id=new.id) then raise exception 'Linked district';end if;
 end if;
 return new;
end $$;
create trigger guard before insert or update on centers for each row execute function cc.guard_catalog();
create trigger guard before insert or update on branches for each row execute function cc.guard_catalog();
create trigger guard before insert or update on courses for each row execute function cc.guard_catalog();
create trigger guard before insert or update on categories for each row execute function cc.guard_catalog();
create trigger guard before insert or update on districts for each row execute function cc.guard_catalog();
create function cc.safe_delete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return old;end if;
 if old.publication<>'draft' then raise exception 'Only drafts'; end if;
 if tg_table_name='centers' then
 if exists(select from public.branches where center_id=old.id) or exists(select from public.courses where center_id=old.id) or exists(select from public.reviews where center_id=old.id) then raise exception 'Linked record';end if;
 elsif tg_table_name='categories' then
 if exists(select from public.categories where parent_id=old.id) or exists(select from public.courses where category_id=old.id) then raise exception 'Linked record';end if;
 elsif tg_table_name='branches' then
 if exists(select from public.courses where branch_id=old.id) then raise exception 'Linked record';end if;
 elsif tg_table_name='districts' then
 if exists(select from public.branches where district_id=old.id) then raise exception 'Linked record';end if;
 elsif tg_table_name='courses' then
 if exists(select from public.course_views where course_id=old.id) then raise exception 'Linked record';end if;
 end if;
 return old;
end $$;
create trigger safe_delete before delete on centers for each row execute function cc.safe_delete();
create trigger safe_delete before delete on branches for each row execute function cc.safe_delete();
create trigger safe_delete before delete on courses for each row execute function cc.safe_delete();
create trigger safe_delete before delete on categories for each row execute function cc.safe_delete();
create trigger safe_delete before delete on districts for each row execute function cc.safe_delete();
create policy center_files on storage.objects for insert to authenticated with check(bucket_id='center-media' and name~'^[^/]+/[a-zA-Z0-9_-]+\.webp$' and exists(select from public.centers z where z.id::text=split_part(storage.objects.name,'/',1) and (cc.has_role('admin') or cc.owns(z.id))));
create function cc.price_alert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if cc.visible_course(new.id) and (old.price_min,old.price_max) is distinct from (new.price_min,new.price_max) then
 insert into public.notifications(user_id,body) select p.id,left('Цена изменилась · '||new.title,600) from public.profiles p join public.user_library l using(id) where p.price_alerts and l.favorites ? ('course:'||new.id::text);
 end if;return new;
end $$;
create trigger price_alert after update on courses for each row execute function cc.price_alert();
revoke all on function cc.guard_catalog() from public,anon,authenticated;
revoke all on function cc.safe_delete() from public,anon,authenticated;
revoke all on function cc.price_alert() from public,anon,authenticated;
revoke all on function cc.owns(uuid) from public;
grant execute on function cc.owns(uuid) to anon,authenticated;
revoke all on function cc.visible_branch(uuid) from public;
grant execute on function cc.visible_branch(uuid) to anon,authenticated;
revoke all on function cc.visible_course(uuid) from public;
grant execute on function cc.visible_course(uuid) to anon,authenticated;
insert into cc.migrations(version,checksum) values ('018','157d2098a47f98f5e6f287d8b44a53afc972c83b29251239424117e3ce46d756');
commit;

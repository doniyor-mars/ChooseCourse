begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='020' and checksum='e95580d408605efc4ec8ce024c2747e83439d8b8cfd93b04877027c08fd361f9')
    or exists(select from cc.migrations where version='021') then
   raise exception 'Unexpected migration order: 021';
 end if;
end $$;
create table imports(id uuid primary key default gen_random_uuid(),target text not null check(target in ('centers','branches','courses','categories','districts')),source text not null,source_url text not null,
 obtained_at timestamptz not null default now(),checked_at timestamptz,confidence text not null default 'unverified',status text not null default 'pending' check(status in ('pending','approved','rejected')),payload jsonb not null,
 check(jsonb_typeof(payload)='array' and jsonb_array_length(payload) between 1 and 500));
alter table imports enable row level security;
create policy admin_import on imports for all using(cc.has_role('admin')) with check(cc.has_role('admin'));
revoke all on imports from public,anon,authenticated;
grant select,insert on imports to authenticated;
create trigger audit after insert or update on imports for each row execute function cc.audit();
create function review_import(batch uuid,approve boolean) returns void language plpgsql security invoker set search_path='' as $$
declare b public.imports;v jsonb;metadata jsonb;
begin
 if not cc.has_role('admin') then raise exception 'Access denied';end if;
 select * into strict b from public.imports where id=batch and status='pending' for update;
 if approve then
 if b.target='categories' and exists(
   select 1 from jsonb_array_elements(b.payload) e left join public.categories c on c.slug=e->>'slug'
   group by e->>'slug' having count(*)>1 or count(c.id)>0
 ) then raise exception 'Duplicate category';end if;
 if b.target='districts' and exists(
   select 1 from jsonb_array_elements(b.payload) e left join public.districts d on d.city=e->>'city' and d.name=e->>'name'
   group by e->>'city',e->>'name' having count(*)>1 or count(d.id)>0
 ) then raise exception 'Duplicate district';end if;
 metadata=jsonb_build_object('source',b.source,'url',b.source_url,'obtained_at',b.obtained_at,'checked_at',now(),'confidence','reviewed','moderation','approved','batch',batch);
 for v in select value from jsonb_array_elements(b.payload) loop
 if b.target='centers' then
 insert into public.centers(name,description,logo,gallery,phone,telegram,instagram,website,email,verification,publication,provenance)
 select x.name,x.description,x.logo,x.gallery,x.phone,x.telegram,x.instagram,x.website,x.email,'pending','draft',metadata from jsonb_populate_record(null::public.centers,v) x;
 elsif b.target='branches' then
 insert into public.branches(center_id,city,district_id,address,lat,lon,phone,hours,contacts,rating,rating_count,rating_source,rating_checked_at,publication,provenance)
 select x.center_id,x.city,x.district_id,x.address,x.lat,x.lon,x.phone,x.hours,x.contacts,x.rating,x.rating_count,x.rating_source,x.rating_checked_at,'draft',metadata from jsonb_populate_record(null::public.branches,v) x;
 elsif b.target='courses' then
 insert into public.courses(center_id,branch_id,category_id,title,description,program,price_min,price_max,price_currency,payment_period,price_status,price_source,price_checked_at,duration_text,schedule,format,age_group,teaching_language,level,trial,certificate,teachers,seats,publication,provenance)
 select x.center_id,x.branch_id,x.category_id,x.title,x.description,x.program,x.price_min,x.price_max,coalesce(x.price_currency,'UZS'),x.payment_period,'auto_found',x.price_source,x.price_checked_at,x.duration_text,x.schedule,x.format,x.age_group,x.teaching_language,x.level,x.trial,x.certificate,x.teachers,x.seats,'draft',metadata from jsonb_populate_record(null::public.courses,v) x;
 elsif b.target='categories' then
 insert into public.categories(parent_id,name,slug,publication,provenance)
 select x.parent_id,x.name,x.slug,'draft',metadata from jsonb_populate_record(null::public.categories,v) x;
 elsif b.target='districts' then
 insert into public.districts(city,name,publication,provenance)
 select x.city,x.name,'draft',metadata from jsonb_populate_record(null::public.districts,v) x;
 end if;
 end loop;
 end if;
 update public.imports set status=case when approve then 'approved' else 'rejected' end,checked_at=now(),confidence=case when approve then 'reviewed' else 'unverified' end where id=batch;
end $$;
grant update(status,checked_at,confidence) on imports to authenticated;
revoke execute on function review_import from public,anon;
grant execute on function review_import to authenticated;

insert into cc.migrations(version,checksum) values ('021','dfb0479e5245bb680f5d55f2c25259bc3d60b3d7760de51c1436bd87caf5b3ec');
commit;

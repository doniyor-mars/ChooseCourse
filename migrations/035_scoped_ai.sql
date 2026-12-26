begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='034' and checksum='a2c6075c953cf4812a9b7d6370bdcedb01d8f32c305d5223cf77f35c2ad762b2') or exists(select from cc.migrations where version='035') then raise exception 'Unexpected migration order'; end if;
end $$;
-- Store only a digest. The server bearer token grants quota accounting only.
create table cc.ai_credentials (fingerprint text primary key check(length(fingerprint)=64));
alter table cc.ai_credentials enable row level security;
revoke all on cc.ai_credentials from public,anon,authenticated;
create function public.ai_admission(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare token text := current_setting('request.headers',true)::jsonb->>'x-cc-guard';
begin
 if token is null or length(token)<>64 or not exists (
   select from cc.ai_credentials where fingerprint=encode(sha256(convert_to(token,'UTF8')),'hex')
 ) then raise insufficient_privilege using message='Forbidden'; end if;
 return public.ai_guard(p);
end $$;
revoke all on function public.ai_admission(jsonb) from public, authenticated;
grant execute on function public.ai_admission(jsonb) to anon;
create or replace function public.ai_candidates(f jsonb) returns table(id uuid, item jsonb)
language sql stable security invoker set search_path='' as $$
 with candidates as materialized (
 select c.id,c.title,c.category_id,c.center_id,c.branch_id,c.price_min,c.price_max,c.price_status,
 c.price_checked_at,c.price_source,c.price_currency,c.payment_period,c.format,c.age_group,
 c.teachers,c.certificate,c.trial,c.level,c.schedule,c.program,c.duration_text,c.description,c.teaching_language,c.program_source
 from public.courses c
 where (not (f?'after') or c.id>(f->>'after')::uuid)
 and (not (f?'keys') or f->'keys' ? c.id::text or f->'keys' ? ('center:'||c.center_id)
   or exists(select from public.branches b where b.center_id=c.center_id and f->'keys' ? ('branch:'||b.id)))
 and (not (f?'categories') or f->'categories' ? c.category_id::text)
 and (not (f?'format') or c.format::text=f->>'format')
 and (not (f?'age') or c.age_group::text in ('all',f->>'age'))
 and (not (f?'monthly') or c.payment_period='month')
 and (not (f?'max') or (c.price_currency='UZS' and (c.price_min is not null or c.price_max is not null)
      and (c.price_min is null or c.price_min<=(f->>'max')::numeric)))
 and (not (f?'cities' or f?'district') or
    (not (f?'district') and (c.format='online' or exists(select from public.training_areas() a where a.center_id=c.center_id and a.locality=f->>'city')))
    or exists(select from public.branches b where b.center_id=c.center_id
    and (c.branch_id is null or b.id=c.branch_id)
    and (not (f?'cities') or f->'cities' ? b.city)
    and (not (f?'district') or b.district_id::text=f->>'district')))
 order by c.id limit 80
 ), selected_centers as materialized (
 select distinct center_id from candidates
 ), reviews as (
 select r.center_id,round(avg(r.rating),1) center_rating,count(*) review_count
 from public.feedback r join selected_centers z on z.center_id=r.center_id
 where r.status='published' group by r.center_id
 ), locations as (
 select site.course_id,jsonb_agg(jsonb_build_object('id',site.branch_id) order by site.branch_id) locations
 from public.course_sites site join candidates c on c.id=site.course_id group by site.course_id
 ), outlets as (
 select b.center_id,jsonb_agg(jsonb_build_object('id',b.id,'city',b.city,
 'district_id',b.district_id,'address',b.address,'rating',b.rating,'rating_count',b.rating_count,
 'rating_checked_at',b.rating_checked_at,'rating_source',b.rating_source) order by b.id) branches
 from public.branches b join selected_centers z on z.center_id=b.center_id group by b.center_id
 )
 select c.id,to_jsonb(c)||jsonb_build_object(
 'sites',l.locations,'summary',to_jsonb(s),
 'centers',jsonb_build_object('name',z.name,'verification',z.verification,'verified_on',z.verified_on,
 'area',case when r.id is not null then jsonb_build_object('locality',t.name,'region',r.name) end,
 'branches',b.branches))
 from candidates c join public.centers z on z.id=c.center_id
 left join locations l on l.course_id=c.id
 left join outlets b on b.center_id=c.center_id
 left join public.territories t on t.id=z.admission_area and z.publication='published' and z.verification='verified'
 left join public.territories r on r.id=case when t.kind='region' then t.id else t.parent_id end
 left join reviews s on s.center_id=c.center_id order by c.id
$$;
revoke all on function public.ai_candidates(jsonb) from public;
grant execute on function public.ai_candidates(jsonb) to anon,authenticated;


insert into cc.migrations(version,checksum) values ('035','2bc9b5644449fef63d99d946c9e2ae3ffc69a8806b95a012571da9cbdee12ec0');
commit;

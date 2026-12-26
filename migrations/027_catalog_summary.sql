begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='026' and checksum='8e597d3265affde00d5f75fdf3d2b6a7603860a1473d7e25b3afd9e4b072dddd')
    or exists(select from cc.migrations where version='027') then
   raise exception 'Unexpected migration order: 027';
 end if;
end $$;

-- Only visible courses, published center feedback and aggregated activity.
-- No identities, raw events, audit contents or private reviews are exposed.
create function cc.catalog_summary()
returns table(course_id uuid, added_on date, center_rating numeric, review_count bigint, popular_rank bigint)
language sql stable security definer set search_path='' as $$
 with visible as materialized (
   select c.id,c.center_id from public.courses c where cc.visible_course(c.id)
 ), added as (
   select a.record_id, min(a.created_at at time zone 'Asia/Tashkent')::date as day
   from public.audit_log a where a.entity='courses' and a.operation='INSERT' group by a.record_id
 ), reviews as (
   select f.center_id,round(avg(f.rating),1) rating,count(*) n
   from public.feedback f where f.status='published' group by f.center_id
 ), top_centers as (
   select c.center_id,dense_rank() over(order by count(*) desc) pos
   from public.course_views v join visible c on c.id=v.course_id
   where v.created_at >= now()-interval '30 days' group by c.center_id having count(*)>=5
 )
 select c.id,a.day,r.rating,coalesce(r.n,0),t.pos
 from visible c left join added a on a.record_id=c.id::text
 left join reviews r on r.center_id=c.center_id
 left join top_centers t on t.center_id=c.center_id
 order by c.id
$$;
create function public.catalog_summary()
returns table(course_id uuid, added_on date, center_rating numeric, review_count bigint, popular_rank bigint)
language sql stable security invoker set search_path='' as $$
 select * from cc.catalog_summary()
$$;
revoke all on function cc.catalog_summary(), public.catalog_summary() from public;
grant execute on function cc.catalog_summary(), public.catalog_summary() to anon, authenticated;
notify pgrst, 'reload schema';
insert into cc.migrations(version,checksum) values ('027','ed2611de4a25eb96e6e72bcb3e1445cfb201f701f5a1bd1ba0e6f806c3af5502');
commit;

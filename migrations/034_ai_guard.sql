begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='033' and checksum='0de66b254443350d63a0da2059c36c8dd3be514d0a25e759fe6b0a4e7e978411')
 or exists(select from cc.migrations where version='034') then raise exception 'Unexpected migration order'; end if;
end $$;

-- No plaintext identities, tokens or prompts. Serialize short accounting transactions
-- only. No network I/O while holding a lock.
create table cc.ai_state (
 singleton boolean primary key default true check(singleton),
 blocked_until timestamptz, strikes int not null default 0
);
insert into cc.ai_state default values;
create table cc.ai_events (
 id bigint generated always as identity primary key, ts timestamptz not null,
 ip text, account text, stage text not null,
 input_tokens bigint not null default 0, output_tokens bigint not null default 0,
 settled boolean not null default false
);
create index ai_window on cc.ai_events(ts);
create table cc.ai_version(singleton boolean primary key default true check(singleton), revision bigint not null default 1);
insert into cc.ai_version default values;
alter table cc.ai_events enable row level security;
alter table cc.ai_state enable row level security;
alter table cc.ai_version enable row level security;
revoke all on cc.ai_events,cc.ai_state,cc.ai_version from public,anon,authenticated;
create function cc.ai_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update cc.ai_version set revision=revision+1;
 return null;
end $$;
revoke all on function cc.ai_changed() from public,anon,authenticated;
do $$ declare tbl text;
begin
 foreach tbl in array array['categories','districts','centers','branches','courses','course_sites','feedback','territories'] loop
 execute format('create trigger ai_revision after insert or update or delete or truncate on public.%I for each statement execute function cc.ai_changed()',tbl);
 end loop;
end $$;

create function public.ai_guard(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 op text:=p->>'op'; t timestamptz; cutoff timestamptz; day_start timestamptz;
 s cc.ai_state; ticket bigint; wait_sec int;
begin
 select * into strict s from cc.ai_state for update;
 t:=clock_timestamp();
 cutoff:=t-interval '60 seconds';
 day_start:=date_trunc('day',t at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
 delete from cc.ai_events where ts<least(day_start,cutoff) or (stage='entry' and ts<cutoff);
 if op='entry' then
  if exists(select from cc.ai_events where stage='entry' and ip=p->>'ip' and ts>t-interval '3 seconds')
   or (select count(*) from cc.ai_events where stage='entry' and ip=p->>'ip') >= (p->>'ipLimit')::int
   or (select count(*) from cc.ai_events where stage='entry' and account=p->>'account') >= (p->>'userLimit')::int
  then return '{"denied":"rate"}'; end if;
  insert into cc.ai_events(ts,ip,account,stage) values(t,p->>'ip',p->>'account','entry');
  return jsonb_build_object('revision',(select revision from cc.ai_version));
 elsif op='reserve' then
  if s.blocked_until>t then return jsonb_build_object('denied','quota','retry',ceil(extract(epoch from s.blocked_until-t))); end if;
  if (select count(*) filter(where ts>=cutoff)>=(p->>'rpm')::int
     or count(*) filter(where ts>=day_start)>=(p->>'rpd')::int
     or coalesce(sum(input_tokens+output_tokens) filter(where ts>=cutoff),0)+(p->>'input')::bigint+(p->>'output')::bigint>(p->>'tpm')::bigint
     from cc.ai_events where stage<>'entry')
  then return '{"denied":"quota"}'; end if;
  insert into cc.ai_events(ts,stage,input_tokens,output_tokens)
  values(t,p->>'stage',(p->>'input')::bigint,(p->>'output')::bigint) returning id into ticket;
  return jsonb_build_object('ticket',ticket);
 elsif op='settle' then
  update cc.ai_events set input_tokens=(p->>'input')::bigint,output_tokens=(p->>'output')::bigint,settled=true
   where id=(p->>'ticket')::bigint and stage<>'entry' and not settled;
  return '{"ok":true}';
 elsif op='cooldown' then
  wait_sec:=greatest((p->>'retry')::int,least(300,5*(2^case when s.blocked_until<t-interval '10 minutes' then 0 else s.strikes end)::int));
  update cc.ai_state set blocked_until=greatest(blocked_until,t+make_interval(secs=>wait_sec)),
   strikes=case when blocked_until<t-interval '10 minutes' then 1 else least(7,strikes+1) end;
  return jsonb_build_object('retry',wait_sec);
 end if;
 raise exception 'Invalid operation';
end $$;
revoke all on function public.ai_guard(jsonb) from public,anon,authenticated;
grant execute on function public.ai_guard(jsonb) to service_role;
-- Execute with the public catalog role, never with the accounting credential.
create function public.ai_candidates(f jsonb) returns table(id uuid, item jsonb)
language sql stable security invoker set search_path='' as $$
 with candidates as materialized (
 select c.id,c.title,c.category_id,c.center_id,c.branch_id,c.price_min,c.price_max,c.price_status,
 c.price_checked_at,c.price_source,c.price_currency,c.payment_period,c.format,c.age_group,
 c.level,c.schedule,c.program,c.duration_text,c.description,c.teaching_language,c.program_source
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

insert into cc.migrations(version,checksum) values ('034','a2c6075c953cf4812a9b7d6370bdcedb01d8f32c305d5223cf77f35c2ad762b2');
commit;

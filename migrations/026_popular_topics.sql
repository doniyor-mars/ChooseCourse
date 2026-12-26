begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='025' and checksum='d962182bc330a0612cadece38fb33f809064c2ab3fffcba1c38e047c1b5fe060')
    or exists(select from cc.migrations where version='026') then
   raise exception 'Unexpected migration order: 026';
 end if;
end $$;

-- Return fixed labels only. Never publish raw queries or individual activity.
create function public.popular_topics() returns table(topic text)
language sql stable security definer set search_path='' as $$
 with labels(label,terms) as (values
  ('English',array['english','английский','ingliz tili']),
  ('IELTS',array['ielts']), ('Python',array['python','питон']),
  ('IT',array['it']), ('Frontend',array['frontend','фронтенд']),
  ('Backend',array['backend','бэкенд']), ('SAT',array['sat']),
  ('SMM',array['smm']), ('Design',array['дизайн','design','dizayn']),
  ('Math',array['математика','math','matematika']),
  ('Chinese',array['китайский','chinese','xitoy tili']),
  ('Korean',array['корейский','korean','koreys tili'])
 )
 select l.label from labels l join public.search_log s on lower(btrim(s.query))=any(l.terms)
 where s.created_at>=current_timestamp-interval '30 days' and s.results_count>0
 group by l.label having count(*)>=5
 order by count(*) desc,l.label limit 6
$$;
revoke all on function public.popular_topics() from public;
grant execute on function public.popular_topics() to anon,authenticated;
notify pgrst, 'reload schema';
insert into cc.migrations(version,checksum) values ('026','8e597d3265affde00d5f75fdf3d2b6a7603860a1473d7e25b3afd9e4b072dddd');
commit;

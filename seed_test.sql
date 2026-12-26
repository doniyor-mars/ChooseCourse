begin;
create temp table existing_categories on commit drop as select id from public.categories;
set local search_path = public, pg_temp;
lock table centers, branches, courses, reviews in share row exclusive mode;
create temp table demo_centers on commit drop as select * from (values
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e11'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e21'::uuid, '[ТЕСТ] English Hub', 'Чиланзар', 41.275, 69.205, 4.8, 25, '2ГИС'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e12'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e22'::uuid, '[ТЕСТ] Code School', 'Юнусабад', 41.365, 69.285, 4.5, 12, 'Яндекс Карты'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e13'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e23'::uuid, '[ТЕСТ] Drive Pro', 'Сергели', 41.22, 69.22, 3.9, 8, '2ГИС'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e14'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e24'::uuid, '[ТЕСТ] Kids Land', 'Мирзо-Улугбек', 41.34, 69.33, 5, 3, '2ГИС'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e15'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e25'::uuid, '[ТЕСТ] Online Lang', 'Шайхантахур', 41.32, 69.23, null, null, null)
) as v(cid,bid,label,area,x,y,score,votes,source);
create temp table demo_courses on commit drop as select * from (values
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e31'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e11'::uuid, 'General English', 'english', 500000, 700000, 'offline', 'adults', '3 месяца', 'auto_found'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e32'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e11'::uuid, 'IELTS 6.5', 'ielts', 1000000, 1400000, 'hybrid', 'adults', '2 месяца', 'confirmed'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e33'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e12'::uuid, 'Python с нуля', 'programming', 800000, 1200000, 'offline', 'teens', '4 месяца', 'auto_found'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e34'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e12'::uuid, 'Frontend', 'programming', 1500000, 2000000, 'online', 'adults', '6 месяцев', 'center_claimed'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e35'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e13'::uuid, 'Категория B', 'driving', 2500000, 3200000, 'offline', 'adults', '3 месяца', 'auto_found'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e36'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e14'::uuid, 'Подготовка к школе', 'kids', 300000, 450000, 'offline', 'children', '9 месяцев', 'auto_found'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e37'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e14'::uuid, 'Английский для детей', 'english', 400000, 600000, 'offline', 'children', '6 месяцев', 'auto_found'),
  ('abdf227e-8d56-4bd4-bf38-bc91fbce8e38'::uuid, 'abdf227e-8d56-4bd4-bf38-bc91fbce8e15'::uuid, 'English online', 'english', 200000, 350000, 'online', 'all', '3 месяца', 'center_claimed')
) as v(course_id,cid,label,cat,low,high,mode,age,duration,status);

do $$
begin
  if exists (select from centers c join demo_centers d on c.id=d.cid or c.name=d.label
    where c.id<>d.cid or c.name<>d.label or c.description is distinct from 'choosecourse-demo-abdf227e')
  or exists (select from branches b join demo_centers d on b.id=d.bid or b.center_id=d.cid
    where b.id<>d.bid or b.center_id<>d.cid)
  or exists (select from courses c left join demo_courses t on c.id=t.course_id
    where (c.center_id in (select cid from demo_centers) or c.branch_id in (select bid from demo_centers) or t.course_id is not null)
      and (c.center_id is distinct from t.cid or c.title is distinct from t.label or c.extra->>'seed' is distinct from 'abdf227e'))
  or exists (select from reviews where center_id in (select cid from demo_centers))
  then raise exception 'Конфликт тестовых данных или дополнительные зависимые записи. Операция отменена.';
  end if;
end $$;
do $$
begin
  if exists (select from demo_centers t where not exists
    (select from districts d where d.city='Ташкент' and d.name=t.area))
  then raise exception 'В справочнике отсутствует нужный район Ташкента'; end if;
end $$;

insert into categories(name,slug) values ('Языки','languages'),('IT','it'),('Автошкола','driving'),('Детские центры','kids')
on conflict (slug) do nothing;
insert into categories(name,slug,parent_id)
select 'Английский','english',id from categories where slug='languages'
union all select 'Программирование','programming',id from categories where slug='it'
on conflict (slug) do nothing;
insert into categories(name,slug,parent_id)
select 'IELTS','ielts',id from categories where slug='english' on conflict (slug) do nothing;

insert into centers(id,name,description)
select cid,label,'choosecourse-demo-abdf227e' from demo_centers on conflict (id) do nothing;
insert into branches(id,center_id,city,district_id,lat,lon,rating,rating_count,rating_source)
select t.bid,t.cid,d.city,d.id,t.x,t.y,t.score,t.votes,t.source
from demo_centers t join districts d on d.city='Ташкент' and d.name=t.area on conflict (id) do nothing;
insert into courses(id,center_id,branch_id,category_id,title,price_min,price_max,format,age_group,duration_text,price_status,extra)
select v.course_id,v.cid,t.bid,c.id,v.label,v.low,v.high,v.mode,v.age,v.duration,v.status,'{"seed":"abdf227e"}'::jsonb
from demo_courses v join demo_centers t using(cid) join categories c on c.slug=v.cat on conflict (id) do nothing;
do $$ begin
 if exists(select from information_schema.columns where table_schema='public' and table_name='courses' and column_name='publication') then
 update categories set publication='published' where id not in (select id from existing_categories) and slug in ('languages','english','ielts','it','programming','driving','kids');
 update centers set publication='published' where id in(select cid from demo_centers);
 update branches set publication='published' where id in(select bid from demo_centers);
 update courses set publication='published' where id in(select course_id from demo_courses);
 end if;
end $$;
commit;

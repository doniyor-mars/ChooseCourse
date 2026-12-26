begin;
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
delete from courses where id in (select course_id from demo_courses);
delete from branches where id in (select bid from demo_centers);
delete from centers where id in (select cid from demo_centers);
commit;

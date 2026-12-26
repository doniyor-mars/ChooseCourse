begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='036' and checksum='f13732c5dd035b6a16b0bf22ba6a0cbb012dcfddadb605d9e2357c36141b02c0') or exists(select from cc.migrations where version='037') then raise exception 'Unexpected migration order'; end if;
end $$;
-- [organization, source, phone, outlets, courses, description, existing, type]
-- outlet: address, city, district, latitude, longitude, hours, phone, source
-- course: slug, title, amount, period, duration, format, age, trial, level, schedule, certificate, from_only
do $$
declare
 z jsonb; b jsonb; c jsonb; cid uuid; bid uuid; cat bigint; src jsonb;
 checked constant date := date '2026-12-24'; town text; source text;
begin
 for z in select value from jsonb_array_elements($records$[
["Светофор","https://avtomaktab-svetofor.uz/filialy/",null,[["проспект Амира Темура, 47","Ташкент","Мирабад"],["Юнусабад · точный адрес уточните в автошколе","Ташкент","Юнусабад"],["Мирзо-Улугбек · точный адрес уточните в автошколе","Ташкент","Мирзо-Улугбек"],["Шайхантахур · точный адрес уточните в автошколе","Ташкент","Шайхантахур"],["Яккасарай · точный адрес уточните в автошколе","Ташкент","Яккасарай"],["Яшнабад · точный адрес уточните в автошколе","Ташкент","Яшнабад"],["Алмазар · точный адрес уточните в автошколе","Ташкент","Алмазар"],["Учтепа · точный адрес уточните в автошколе","Ташкент","Учтепа"],["Сергели · точный адрес уточните в автошколе","Ташкент","Сергели"]],[],null,true],
["Born2Swim","https://born2swim.uz/branches/",null,[["Pro · Кушбеги, 56","Ташкент",null,null,null,null,"+998909242004"],["Нукус, 86, корпус 3","Ташкент",null,null,null,null,"+998712050470"],["Parisien · Мукими, 17","Ташкент",null,null,null,null,"+998994305339"],["Дружба Народов · Фурката, 23","Ташкент",null,null,null,null,"+998981882004"],["Паркент, 170","Ташкент",null,null,null,null,"+998712055770"],["2-й тупик Хисор, 13А","Ташкент","Юнусабад",null,null,null,"+998555132004"],["Амира Темура, 145","Самарканд",null,null,null,null,"+998990832004"]],[["swimming","Плавание · 0–8 лет",null,null,null,"offline","children"],["swimming","Pro · плавание от 7 лет и для взрослых",null,null,null,"offline"]],"Детские бассейны и отдельный филиал Pro для детей от семи лет и взрослых."],
["SHARK TEAM","https://sharkteam.uz/ru/contacts","+998 90 187 45 01",[["Школа №117 · Хитой, 9","Ташкент","Юнусабад"],["Школа №22 · Себзар, 26","Ташкент","Алмазар"],["Школа №288 · Юнусабад-18, 17А","Ташкент","Юнусабад"],["Школа №53 · Юнусабад-2, Анорзор","Ташкент","Юнусабад"]],[["basketball","Баскетбол для детей",null,null,null,"offline","children"]],"Детские занятия по баскетболу на базе школ Ташкента. Расписание зависит от площадки."],
["Гёте-Институт Узбекистан","https://www.goethe.de/ins/uz/ru/spr/kur.html","+998 78 140 14 70",[["Амира Темура, 42","Ташкент",null,null,null,null,"+998 78 140 14 70","https://www.goethe.de/ins/uz/ru/ueb/kon.html"]],[["german","Немецкий онлайн",null,null,null,"online",null,null,null,"2 занятия в Zoom в неделю"],["german","Немецкий язык · Стандартный курс"],["german","Немецкий язык · Интенсив"],["german","Немецкий язык · Суперинтенсив"],["german","Немецкий язык · Детский курс"],["german","Немецкий язык · Молодёжный курс"],["german","Немецкий язык · Индивидуальные занятия"]],"Курсы немецкого языка в Ташкенте и онлайн с сопровождением преподавателя."],
["5 Plus","https://5plus.uz/ru/price",null,[],[["english","Английский язык",960000,"month","Расчётный месяц 28 дней"],["development","Раннее развитие · 60 мин",750000,"month","Расчётный месяц 28 дней",null,"children"],["development","Раннее развитие · 80 мин",930000,"month","Расчётный месяц 28 дней",null,"children"]],null,true],
["Alpha","https://alpha.uz/corporate",null,[],[["management","Управленческие навыки"],["sales","Продажи · SPIN"],["business","Сервис и клиентский опыт"],["communication","Фронт-офис и колл-центр"],["project","Управление проектами"],["finance","Финансы для нефинансистов"],["soft-skills","Soft skills"],["management","Программы для топ-менеджмента"],["business","Стратегические сессии"],["business","Тимбилдинг и бизнес-симуляции"]],null,true],
["PROWEB","https://proweb.uz/ru/courses/blender",null,[],[["blender","Blender · анимация и 3D-моделирование"]],null,true],
["PROWEB","https://proweb.uz/ru/courses/datascience",null,[],[["data-science","Data Science · машинное обучение с нуля"]],null,true]
]$records$::jsonb) loop
 source := z->>1;
 src := jsonb_build_object('source',source,'type',coalesce(z->>7,'official'),'checked',checked);
 if (z->>6)::boolean then
   select id into strict cid from centers where name=z->>0 and publication='published';
 else
   if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or
    lower(split_part(website,'/',3))=lower(split_part(source,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
    insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,coalesce(z->3->0->>1,'Ташкент'),source,'manual','Possible duplicate 037',checked) on conflict do nothing;
    continue;
   end if;
   insert into centers(name,website,phone,description,official_source,verified_on,verification,publication,provenance)
   values(z->>0,case when z->>7 is null then source end,z->>2,z->>5,source,checked,'verified','published',src) returning id into cid;
 end if;
 bid := null;
 for b in select value from jsonb_array_elements(z->3) loop
   town:=coalesce(b->>1,'Ташкент');
   select id into bid from branches where center_id=cid and city=town and lower(address)=lower(b->>0);
   if bid is not null then continue; end if;
   insert into branches(center_id,city,address,district_id,territory_id,lat,lon,hours,phone,source_url,publication,provenance)
   values(cid,town,b->>0,(select id from districts where name=b->>2 and city=town),(select id from territories where name=town and kind='city'),
   (b->>3)::numeric,(b->>4)::numeric,b->>5,b->>6,coalesce(b->>7,source),'published',src||jsonb_build_object('source',coalesce(b->>7,source))) returning id into bid;
 end loop;
 for c in select value from jsonb_array_elements(z->4) loop
   select id into strict cat from categories where slug=c->>0 and publication='published';
   if exists(select from courses where center_id=cid and title=c->>1) then continue; end if;
   insert into courses(center_id,category_id,title,branch_id,price_min,price_max,price_currency,payment_period,duration_text,format,age_group,trial,level,schedule,certificate,program_source,price_source,price_status,price_checked_at,publication,provenance)
   values(cid,cat,c->>1,case when jsonb_array_length(z->3)=1 and (c->>5) is distinct from 'online' then bid end,(c->>2)::integer,
    case when not coalesce((c->>11)::boolean,false) then (c->>2)::integer end,'UZS',c->>3,c->>4,c->>5,c->>6,(c->>7)::boolean,c->>8,c->>9,(c->>10)::boolean,
    source,case when c->>2 is not null then source end,case when c->>2 is not null then 'confirmed' else 'auto_found' end,case when c->>2 is not null then checked end,'published',src);
 end loop;
 end loop;
end $$;

insert into course_sites(course_id,branch_id,source_url,checked_on)
 select c.id,b.id,'https://avtomaktab-svetofor.uz/filialy/','2026-12-24' from courses c join branches b using(center_id)
 join centers z on z.id=c.center_id where z.name='Светофор' and c.title='Вождение · категория B'
 on conflict do nothing;
insert into course_sites(course_id,branch_id,source_url,checked_on)
 select c.id,b.id,z.official_source,'2026-12-24' from courses c join branches b using(center_id)
 join centers z on z.id=c.center_id where z.name='SHARK TEAM' or
 (z.name='Born2Swim' and (c.title like 'Pro%')=(b.address like 'Pro%'))
 on conflict do nothing;
update branches b set hours=case when address like 'Школа №53%' then 'Вт, Чт, Сб 18:00–20:30' else 'Вт, Чт, Сб 17:00–20:00' end
 where b.center_id=(select id from centers where name='SHARK TEAM') and hours is null;
update courses c set price_min=x.amount,price_max=x.amount,price_source='https://5plus.uz/ru/price',payment_period='month',price_currency='UZS',price_status='confirmed',price_checked_at='2026-12-24',duration_text=coalesce(duration_text,'Расчётный месяц 28 дней')
 from (values ('Математика',990000),('IELTS',960000)) x(title,amount)
 where c.center_id=(select id from centers where name='5 Plus') and c.title=x.title and price_min is null and price_max is null;
update branches set hours='Пн–Пт 08:30–20:00, Сб 09:00–20:00',phone=coalesce(phone,'+998 78 777 03 50'),source_url='https://5plus.uz/ru/contacts'
 where center_id=(select id from centers where name='5 Plus') and hours is null;
insert into courses(center_id,category_id,branch_id,title,price_min,price_max,price_currency,payment_period,price_status,price_checked_at,price_source,program_source,level,duration_text,schedule,trial,publication,provenance)
 select z.id,k.id,b.id,'Немецкий язык · '||x.label,x.amount,x.amount,'UZS','month','confirmed','2026-12-24',u.url,u.url,'A1–C1','4–24 мес.','3 × 90 мин в неделю',true,'published',jsonb_build_object('source',u.url,'checked','2026-12-24')
 from centers z join branches b on b.center_id=z.id join categories k on k.slug='german'
 join (values ('Алайский','Алайский',900000),('БИЙ','БИЙ',700000),('Юнусабад-19','Сайрам',700000)) x(prefix,label,amount) on starts_with(b.address,x.prefix)
 cross join (values ('https://kings.uz/our_courses/nemetskiy-yazik-v-tashkente/')) u(url)
 where z.name='King’s Academy' and not exists(select from courses c where c.center_id=z.id and c.branch_id=b.id and c.category_id=k.id);
-- Detach broad legacy classifications only where the subject is explicit in the course title.
update courses c set category_id=k.id from categories k,centers z,(values
 ('General Lesson','Литература для поступления в вуз','literature'),('General Lesson','История для поступления в вуз','history'),
 ('General Lesson','Физика для поступления в вуз','physics'),('General Lesson','Химия для поступления в вуз','chemistry'),
 ('General Lesson','Биология для поступления в вуз','biology'),('PROWEB','Аналитик данных','analytics'),
 ('PROWEB','Motion Design и видеомонтаж','motion'),('PROWEB','Интернет-маркетинг','digital-marketing'),
 ('PROWEB','Python Backend','python'),('IT Academy','Python','python'),('IT Academy','Frontend-разработка','frontend')
 ) x(brand,title,slug) where z.id=c.center_id and z.name=x.brand and c.title=x.title and k.slug=x.slug;

insert into cc.migrations(version,checksum) values ('037','45b5f5f2d2e68e449be9772b599c7b2d82ee2ee9e1e76fcb514979a68d7395ee');
commit;

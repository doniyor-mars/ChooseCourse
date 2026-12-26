begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='035' and checksum='2bc9b5644449fef63d99d946c9e2ae3ffc69a8806b95a012571da9cbdee12ec0') or exists(select from cc.migrations where version='036') then raise exception 'Unexpected migration order'; end if;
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
["Pakhtakor Kids","https://pakhtakor-kids.uz/","+998 99 800 42 44",[["Текстильный лицей, рынок Аския","Ташкент","Яккасарай"],["Шота Руставели, школа №25"],["Тарас Шевченко, Фармацевтический институт"],["Школа №128, Байнал-минал","Ташкент","Чиланзар"],["Школа искусств им. Бенькова"],["Школа №168, квартал 3","Ташкент","Чиланзар"],["Ганга, школа №42"],["Школа №66, квартал 1","Ташкент","Чиланзар"],["Сергели-Vа, школа №330","Ташкент","Янгихаёт"]],[["football","Футбол 3–5 лет",null,null,null,"offline","children"],["football","Футбол 6–8 лет",null,null,null,"offline","children"],["football","Футбол 9–11 лет",null,null,null,"offline","children"],["football","Футбол 12–14 лет · Pakhtakor Pro",null,null,null,"offline",null]],"Детская футбольная школа ФК «Пахтакор». Возрастная группа и место тренировок согласуются со школой."],
["Tezkor Avto Maktab","https://www.tezkoravtomaktab.uz/","+998 70 030 36 72",[["Dagbetskey","Самарканд",null,39.667261,66.972831,"09:00–21:00"]],[["licence","Автошкола · категория A",2500000,"course","2 мес.","offline",null,null,null,null,null,false],["licence","Автошкола · категория B",4500000,"course","2,5 мес.","offline",null,null,null,null,null,false],["licence","Автошкола · категория C",4500000,"course","4 мес.","offline",null,null,null,null,null,false],["licence","Автошкола · категория BC",6000000,"course","6 мес.","offline",null,null,null,null,null,false],["licence","Автошкола · категория D",4000000,"course","3 мес.","offline",null,null,null,null,null,true],["licence","Автошкола · категория E",4000000,"course","3 мес.","offline",null,null,null,null,null,true]],"Подготовка водителей. В стоимость полного курса входят теория и практика."],
["Академия Hanyu","https://hanyu-academy.uz/","+998 99 616 66 69",[["Площадь Хамида Алимджана, 3Б","Ташкент","Мирзо-Улугбек"]],[["chinese","Китайский язык онлайн",600000,"month",null,"online",null,true],["chinese","Китайский язык в группе",600000,"month",null,"offline",null,true]],"Школа китайского языка. Занятия в группах с разговорной практикой и поддержкой между уроками."],
["My Chinese","https://mychinese.uz/ru","+998 99 610 76 06",[["Чорсу","Ташкент",null,null,null,"08:00–23:00","+998 99 610 76 06"],["Чиланзар","Ташкент","Чиланзар",null,null,"08:00–23:00","+998 97 116 76 06"],["Ганга","Ташкент",null,null,null,"08:00–23:00"]],[["chinese","Китайский для начинающих",null,null,"3 мес. · 25 занятий",null,null,null,"Beginner"],["hsk","HSK 2 · разговорная группа",null,null,"3 мес. · 30 занятий"],["hsk","HSK 3",null,null,"3 мес. · 30 занятий"],["chinese","Китайский для детей",null,null,"6 мес. · 60 занятий",null,"children"]],"Период оплаты опубликованного тарифа требует уточнения."],
["Robify Academy","https://robifyacademy.uz/","+998 55 517 78 88",[["ул. Чиланзар, 82, 5 этаж","Ташкент","Чиланзар",null,null,"Пн–Сб 09:00–21:00"]],[["python","Программирование для начинающих · Scratch и Python Web",null,null,"9 мес.","offline","teens",true,"Beginner","3 раза в неделю"],["robotics","Робототехника",null,null,"12 мес.","offline","children",true,null,"3 раза в неделю"]],"На странице курса программирования указан возраст 9–17 лет, в общих условиях академии 6–16 лет. Уточните возможность зачисления."],
["Muffin Pastry & Bakery School","https://muffin.uz/","+998 97 770 90 31",[],[["pastry","Торты",null,null,"3 дня",null,null,null,null,null,true],["pastry","Венская выпечка и хлеб",null,null,"2–4 дня",null,null,null,null,null,true],["pastry","Универсальный кондитер",null,null,"3 дня",null,null,null,null,null,true],["pastry","Современная витрина",null,null,"3 дня",null,null,null,null,null,true],["pastry","Муссовые торты",null,null,"3 дня",null,null,null,null,null,true],["pastry","Макаронс",null,null,"1–2 дня",null,null,null,null,null,true],["cooking","Завтраки и бранчи",null,null,"1 день",null,null,null,null,null,true],["pastry","Полезный хлеб",null,null,"2 дня",null,null,null,null,null,true],["cooking","Итальянская кухня",null,null,"1–2 дня",null,null,null,null,null,true],["pastry","Праздничная выпечка",null,null,"3 дня",null,null,null,null,null,true],["pastry","Эклеры и тарты",null,null,"3 дня",null,null,null,null,null,true],["pastry","Печенье в ассортименте",null,null,null,null,null,null,null,null,true]],"Кондитерская школа в Ташкенте. Материалы включены в стоимость. Точный адрес уточните у школы."],
["Cambridge Learning Center","https://cambridgeonline.uz/ru/branches",null,[["Drujba 1 · метро Дружба Народов, TBC Bank","Ташкент","Чиланзар"],["Drujba 2 · метро Дружба Народов, TBC Bank","Ташкент","Чиланзар"],["ул. Кувасой, ориентир Najot Ta’lim","Фергана"],["ул. Шохрух Мирзо, 7","Самарканд"]],[],null,true],
["Najot Ta’lim","https://kurslar.najottalim.uz/filiallar",null,[["Xadra · Sebzor 1","Ташкент","Шайхантахур"]],[],null,true],
["Inter Nation English School","https://inter-nation.uz/ru",null,[["ул. Алишера Навои, 31А","Наманган",null,40.992832,71.670115,"08:00–22:00","+998787777707","https://inter-nation.uz/ru/location/namangan"],["ул. Гагарина, 128","Самарканд",null,39.657384,66.93573,"08:00–22:00","+998787777707","https://inter-nation.uz/ru/location/samarqand-gagarin"],["ул. Сайилгох, 47А","Фергана",null,40.387691,71.789037,"08:00–22:00","+998787777707","https://inter-nation.uz/ru/location/fargona"]],[],null,true],
["Samarqand shahar 4-son texnikumi","https://samarkand-vtc.uz/ru/avtoshkola/",null,[],[["licence","Автошкола для учащихся центра · B"],["licence","Автошкола для учащихся центра · B, C"]],null,true],
["Gordon’s Academy","https://gordonsacademy.uz/ru/",null,[],[["english","Общий английский"],["english","Разговорный английский"],["english","Английский для детей",null,null,null,null,"children"],["ielts","Pre-IELTS"],["ielts","Подготовка к IELTS"],["english","Корпоративный английский"],["english","Интенсив по английскому",null,null,"8 недель"]],null,true],
["Odil Ahmedov FA","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["4-й переулок Лутфий, 38","Ташкент","Чиланзар"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["FC Do‘stlik","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Жар Арык-3, школа №299","Ташкент","Шайхантахур"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Lider Best","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Буз-1, 8А","Ташкент","Мирзо-Улугбек"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["FC Tractor","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Олтинтопган, 25","Ташкент","Бектемир"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Tadjiyev Start","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Авиасозлар-2, школа №149","Ташкент","Яшнабад"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["BO‘FK Sputnik","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Файзли, 1-й проезд Кипчок, 31А","Ташкент","Янгихаёт"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Paxtakor Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Сади Сирожиддинова, 2","Ташкент","Яккасарай"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Yoshlik","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Хосилот, 2-й проезд, 25","Ташкент","Чиланзар"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["FA Amirova","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Ш. Рашидова, 94А","Ташкент","Юнусабад"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Shtutgart","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Бунёдкор, 24/1","Ташкент","Чиланзар"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["FC Phoenix","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Оккургон, 14А","Ташкент","Мирзо-Улугбек"]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Jizzax Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["ул. Ислама Каримова, техникум","Джизак",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Navruz","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["ул. Ислама Каримова, Политехнический институт","Джизак",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Turon","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["махалля Турон, школа №9","Джизак",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Spartak Jizzax","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Амир Темур, школа №23","Джизак",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Navoiy Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Парк отдыха, поля с искусственным покрытием","Навои",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Alisher Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Стадион «Кимёгар»","Навои",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Qizilqum Kids","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Школа №18, футбольное поле","Навои",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Best Boyst","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Школа №23, футбольное поле","Навои",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Qosimov Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Школа №1, футбольное поле","Зарафшан",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Alpha Kids","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Школа №1","Нукус",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Ahmad Junior","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["массив Согдиана, 54/2","Самарканд",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"],
["Motrid FK","https://api-portal.gov.uz/uploads/21/2026/01/26/26dd8c6a-6495-fe46-2c6b-4a4f41c62876_media_.pdf",null,[["Футбольное поле Мотрид","Самарканд",null]],[["football","Футбол",null,null,null,"offline"]],"Частная футбольная школа из перечня Министерства спорта за январь 2026 года. Уточните текущий набор и место тренировок.",false,"registry"]
 ]$records$::jsonb) loop
 source := z->>1;
 src := jsonb_build_object('source',source,'type',coalesce(z->>7,'official'),'checked',checked);
 if (z->>6)::boolean then
   select id into strict cid from centers where name=z->>0 and publication='published';
 else
   if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or
    lower(split_part(website,'/',3))=lower(split_part(source,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
    insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,coalesce(z->3->0->>1,'Ташкент'),source,'manual','Possible duplicate 036',checked) on conflict do nothing;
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
update centers set telegram=coalesce(telegram,'https://t.me/muffin_tashkent'),instagram=coalesce(instagram,'https://www.instagram.com/muffin.uz/') where official_source='https://muffin.uz/';
update centers set founded_year=coalesce(founded_year,2013),official_source=coalesce(official_source,'https://inter-nation.uz/ru'),verified_on=coalesce(verified_on,'2026-12-24') where name='Inter Nation English School';
update courses set teachers=coalesce(teachers,'Miss Alexandra · Италия, опыт более 20 лет'), schedule=coalesce(schedule,'3 × 80 мин в неделю'),trial=coalesce(trial,true),
 price_min=1740000,price_max=1740000,payment_period='month',price_currency='UZS',price_status='confirmed',price_source='https://gordonsacademy.uz/ru/pricing/',price_checked_at='2026-12-24'
where center_id=(select id from centers where name='Gordon’s Academy') and title='Итальянский язык' and price_min is null and price_max is null;
update branches b set address=x.addr,lat=x.lat,lon=x.lon,phone=coalesce(phone,'+998787777707'),hours=coalesce(hours,'08:00–22:00'),source_url=x.url,
 provenance=coalesce(provenance,'{}')||jsonb_build_object('prior_label',b.address,'source',x.url,'checked','2026-12-24')
 from (values
 ('Минор','Минор · Амир Темур, 86',41.329179,69.283081,'https://inter-nation.uz/ru/location/minor'),
 ('Ойбек','Ойбек · Афросиаб, 16',41.299104,69.272534,'https://inter-nation.uz/ru/location/oybek'),
 ('C1','C1 · Шахрисабз, 1',41.313824,69.286838,'https://inter-nation.uz/ru/location/c1'),
 ('Дружба Народов','Дружба Народов · Ислама Каримова, 8/1',41.311298,69.245213,'https://inter-nation.uz/ru/location/drujba'),
 ('Максим Горький','Максим Горький · Буюк Ипак Йули, 105Б',41.326731,69.330710,'https://inter-nation.uz/en/location/maksim')
 ) x(label,addr,lat,lon,url) where b.center_id=(select id from centers where name='Inter Nation English School') and b.address='Филиал «'||x.label||'» · адрес уточните в школе' and b.lat is null;
insert into course_sites(course_id,branch_id,source_url,checked_on)
 select c.id,b.id,b.source_url,'2026-12-24' from courses c join branches b using(center_id)
 where c.title in ('Английский язык','IELTS-X') and c.branch_id is null and b.source_url like 'https://inter-nation.uz/%/location/%'
 and c.center_id=(select id from centers where name='Inter Nation English School')
 on conflict do nothing;
insert into center_leads(name,locality,category_slug,source_url,origin,evidence,checked_on) values
 ('Савод','Ташкент','arabic','https://savodmarkazi.uz/ru','manual','11 адресов, упомянуто 12 филиалов. Проверить недостающий адрес.','2026-12-24'),
 ('Najot Ta’lim','Ташкент','it','https://kurslar.najottalim.uz/filiallar','manual','Chimboy и Xadra имеют одинаковую ссылку. Катартал 1 или 1Б требует сверки.','2026-12-24'),
 ('Robify Academy','Ташкент','python','https://robifyacademy.uz/','manual','В описании программы 9–17 лет, FAQ указывает 6–16. Уточнить границы.','2026-12-24')
 on conflict do nothing;
insert into cc.migrations(version,checksum) values ('036','f13732c5dd035b6a16b0bf22ba6a0cbb012dcfddadb605d9e2357c36141b02c0');
commit;

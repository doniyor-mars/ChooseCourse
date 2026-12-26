begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='040' and checksum='3be2499ad85430cca1bfd4c41b4f5c769718aad64cda98e5e4c47512b70bb95c') or exists(select from cc.migrations where version='041') then raise exception 'Unexpected migration order'; end if;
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
["Центр языкового обучения и консалтинга ТГУВ","https://tsuos.uz/ru/til-talimi-markazi/","+998 99 834 65 03",[["Шахрисабз, 16","Ташкент","Мирабад"]],[["uzbek","Узбекский язык"],["arabic","Арабский язык"],["persian","Персидский язык"],["other-languages","Дари язык"],["other-languages","Пушту язык"],["turkish","Турецкий язык"],["other-languages","Уйгурский язык"],["hindi","Хинди язык"],["other-languages","Урду язык"],["chinese","Китайский язык"],["korean","Корейский язык"],["japanese","Японский язык"],["russian","Русский язык"],["english","Английский язык"],["german","Немецкий язык"],["french","Французский язык"],["spanish","Испанский язык"],["ielts","Подготовка к IELTS"],["toefl","Подготовка к TOEFL"],["jlpt","Подготовка к JLPT"],["international","Подготовка к DSD"],["delf","Подготовка к DELF"],["hsk","Подготовка к HSK"],["sat","Подготовка к SAT"],["international","Подготовка к GMAT"],["international","Подготовка к GRE"],["speaking","Ораторское искусство"],["computer","Компьютерная грамотность"],["enterprise","Бизнес-планирование и стартапы"],["uni","Подготовка к поступлению в вуз"]],"Центр при Ташкентском государственном университете востоковедения. Языковые группы открыты и для слушателей, которые не учатся в университете."],
["СТАЛЬ · Академия","https://stalsalon.uz/academy/","+998 93 158 08 80",[["ТЦ Alfraganus, махалля Тонг Юлдузи","Ташкент","Мирабад"]],[["barber","Барбер с нуля",12000000,"course","8 недель",null,null,null,"Beginner"],["barber","Геометрия удлинённых стрижек",8000000,"course","3 недели"],["barber","Быстрый старт",8000000,"course","4 недели",null,null,null,"Beginner"]],"Начальная подготовка барберов и повышение квалификации действующих мастеров."],
["Театр+","https://theaterplus.uz/theater-school/acting/","+998 71 232 16 52",[["Матбуотчилар, 17"]],[["theatre","Актёрское мастерство · физический театр",null,null,"90 мин","offline",null,null,null,"4 занятия в месяц"]],"Детские и подростковые группы 3–7, 8–12 и 13–16 лет. Уточните период оплаты."],
["Top Expert","https://topexpert.uz/contacts/","+998 78 150 02 08",[["Абдуллы Каххара, 47, этаж 3, кабинет 5"]],[["seo","Практический курс SEO"],["digital-marketing","Контекстная реклама"],["digital-marketing","Яндекс Директ"],["digital-marketing","Реклама в Google"]],"Школа цифрового маркетинга. Даты ближайших групп и адрес занятий требуют уточнения."],
["Art Deco Study","https://www.artdecostudy.uz/ru/kursy","+998 93 529 44 66",[["Чиланзар, 81","Ташкент","Чиланзар",null,null,"Пн–Сб 09:00–19:00"]],[["architecture","AutoCAD · архитектура",1200000,"month","4 мес. · 48 занятий",null,null,null,"Beginner","3 × 90 мин в неделю",null,true],["3d","3ds Max · интерьер и экстерьер",1200000,"month","4 мес. · 48 занятий",null,null,null,"Beginner","3 × 90 мин в неделю",null,true]],"Стоимость зависит от формата занятий. В портфолио входят учебные проекты."],
["GENIUSES","https://kursi24.uz/centre/geniuses-uchebnyy-tsentr","+998 71 231 91 93",[["проспект Бунёдкор, 1, метро Новза"]],[["reading","Скорочтение"],["english","Английский язык"],["korean","Корейский язык"],["russian","Русский язык"],["guitar","Гитара"],["drawing","Изобразительное искусство"],["chess","Шахматы"],["math","Математика"],["mental","Ментальная арифметика"],["calligraphy","Каллиграфия"],["ielts","IELTS"],["toefl","TOEFL"],["sat","SAT"],["international","GMAT"]],"По данным Kursi24. Уточните актуальный набор и расписание у центра.",false,"directory"],
["SoS Academy","https://sosacademy.uz/",null,[],[["javascript","JavaScript"],["frontend","jQuery"],["frontend","React / Ajax"],["backend","PHP"],["backend","PHP MySQL"],["backend","Laravel5 Basic"],["backend","Laravel5 Advanced"],["java","Java"],["cpp","C++"],["python","Python"],["design","AutoCAD"],["3d","3ds Max"],["graphic","Photoshop"],["graphic","CorelDRAW"],["industry","Программирование станков с ЧПУ"],["accounting","Бухгалтерский учёт"],["accounting","1С:Бухгалтерия"],["accounting","Налогообложение"],["smm","SMM для начинающих"],["smm","SMM для специалистов"]],null,true],
["Mohirdev","https://mohirdev.uz/kurslar/",null,[],[["frontend","Frontend",null,null,null,"online"],["backend",".NET",null,null,null,"online"],["full-stack","Full Stack Python",null,null,null,"online"],["backend","Node.js",null,null,null,"online"],["backend","PHP & Yii",null,null,null,"online"],["ai","NLP",null,null,null,"online"],["ai","Computer Vision",null,null,null,"online"],["frontend","ReactJS",null,null,null,"online"],["ml","AI · Deep Learning",null,null,null,"online"],["data-science","Data Science",null,null,null,"online"],["analytics","Data Analytics",null,null,null,"online"],["computer","Компьютерная грамотность",null,null,null,"online"],["cybersecurity","Безопасность сетей",null,null,null,"online"],["cybersecurity","Python для кибербезопасности",null,null,null,"online"],["devops","Основы DevOps",null,null,null,"online"],["devops","Docker",null,null,null,"online"],["code","Kotlin",null,null,null,"online"],["mobile","Flutter для начинающих",null,null,null,"online"],["backend","Django Rest Framework",null,null,null,"online"],["backend","PostgreSQL",null,null,null,"online"],["code","Go",null,null,null,"online"],["backend","ASP.NET Core MVC",null,null,null,"online"],["frontend","HTML5",null,null,null,"online"],["code","TypeScript",null,null,null,"online"],["full-stack","Django 3 · Full Stack",null,null,null,"online"],["backend","Laravel PHP",null,null,null,"online"]],"Онлайн-платформа с программами подготовки по IT-профессиям и отдельными курсами."],
["PROWEB","https://proweb.uz/ru",null,[],[["games","Старт в IT · игры и программирование",null,null,"12 мес."]],null,true]
]$records$::jsonb) loop
 source := z->>1;
 src := jsonb_build_object('source',source,'type',coalesce(z->>7,'official'),'checked',checked);
 if (z->>6)::boolean then
   select id into strict cid from centers where name=z->>0 and publication='published';
 else
   if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or
    lower(split_part(website,'/',3))=lower(split_part(source,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
    insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,coalesce(z->3->0->>1,'Ташкент'),source,'manual','Possible duplicate 041',checked) on conflict do nothing;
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

update courses set price_max=1600000 where program_source='https://www.artdecostudy.uz/ru/kursy' and price_min=1200000 and price_max is null;
update courses set category_id=(select id from categories where slug='topik')
where center_id=(select id from centers where name='Language Vision') and title='Корейский язык и TOPIK';
update courses set program=coalesce(program,'Lego Mindstorms, Arduino, датчики и сборка роботов')
where center_id=(select id from centers where name='Robify Academy') and title='Робототехника';
update centers set official_source=website where official_source is null and website like 'https://%' and publication='published' and verification='verified'
 and name in ('Cambridge Learning Center','King’s Academy','Skills Lab','Katta Tanaffus','Language Vision','IT Academy','Najot Ta’lim','PROWEB','Светофор','SNR School','Mars IT School','SoS Academy','Skill Space');

insert into cc.migrations(version,checksum) values ('041','34890e5e5370d7e004487389d8f9c1eb3538f32c7e3d4877ed9c82b7da8f1feb');
commit;

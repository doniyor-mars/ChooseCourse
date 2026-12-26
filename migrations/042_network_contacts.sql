begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='041' and checksum='34890e5e5370d7e004487389d8f9c1eb3538f32c7e3d4877ed9c82b7da8f1feb') or exists(select from cc.migrations where version='042') then raise exception 'Unexpected migration order'; end if;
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
["Inter Nation English School","https://inter-nation.uz/ru",null,[["Рудакий, 234 · Дагбитский","Самарканд",null,39.66902,66.968889,"08:00–22:00","+998787777707","https://inter-nation.uz/ru/location/samarqand-dagbitskiy"],["Бобур, 40","Андижан",null,40.75828,72.353183,"08:00–22:00","+998787777707","https://inter-nation.uz/en/location/andijan"]],[],null,true],
["Mars IT School","https://marsit.uz/ru/minor",null,[["Минор · ул. Киёт, 1А","Ташкент","Юнусабад",null,null,"09:00–20:00","+998 78 777 77 57"]],[],null,true],
["SkyChess Academy","https://sky-chess.uz/filiallar?lang=ru",null,[["18-й квартал, 3А","Ташкент","Чиланзар",null,null,"Пн–Пт 10:00–19:00, Сб 10:00–17:00","+998 99 465 00 25"],["Амир Темур, 99А","Ташкент","Юнусабад",null,null,"Пн–Пт 11:00–20:00, Сб 11:00–18:00","+998 99 746 00 25"],["Себзар · Уста-Олим, 3А","Ташкент","Шайхантахур",null,null,"Пн–Пт 10:00–19:00, Сб 10:00–17:00","+998 95 382 00 25"]],[],null,true],
["Спортивный комплекс «Юнусабад»","https://yunsc.uz/","+998 71 234 32 85",[["Ифтихор, 1","Ташкент","Юнусабад"]],[["tennis","Теннис"],["swimming","Плавание"],["dance","Танцы"],["fitness","Фитнес"],["fitness","Кроссфит"],["sports","Сквош"]],"Занятия для детей и взрослых. В комплексе есть крытый бассейн, корты и залы для единоборств."],
["Balance","https://balance-studio.uz/raspisanie-i-ceny/","+998 90 807 57 96",[["Саларская набережная, 7, БЦ Start","Ташкент","Мирзо-Улугбек"]],[["gymnastics","Художественная гимнастика · 3–5 лет",null,null,null,"offline","children",null,null,"Вт, Чт 17:00 или Сб, Вс 10:00"],["dance","Современные танцы · 6–11 лет",null,null,null,"offline","children"],["dance","Танцы с родителями · 2 года"],["dance","K-pop · от 13 лет"],["choreography","Female Choreo"],["fitness","Фитнес-стретчинг"],["fitness","Пилатес Mat"],["yoga","Хатха-йога"],["fitness","Здоровая спина",null,null,"40 мин"]],"Студия для женщин и девочек. Есть детские танцевальные группы, гимнастика и тренировки для взрослых."],
["Йога-спейс","https://yogaspace.uz/",null,[["Кичик Бешагач, 60","Ташкент","Яккасарай"]],[["yoga","Хатха-йога"],["yoga","Йоготерапия и здоровая спина"],["yoga","Аэройога в гамаках"],["fitness","Пилатес"],["fitness","Стретчинг"],["yoga","Йога-флоу и виньяса"],["yoga","Инь-йога и Sound Healing"],["dance","Belly Dance"]],"Практики для начинающих и опытных участников. Есть семейные занятия и мужская группа."],
["Tango Magia","https://www.tangomagia.uz/","+998 97 765 45 81",[["Ц-1, Узбекистон Овози, 21"]],[["dance","Аргентинское танго"],["dance","Женская техника танго"],["dance","Свадебный танец"]],"Школа танцев в Ташкенте. Проводит групповые занятия и помогает поставить свадебный танец."],
["Merci Danse","https://mercidanse.uz/","+998 93 300 23 43",[["Катартал, 60","Ташкент","Чиланзар"]],[["dance","Аргентинское танго"],["dance","Бальные танцы"]],"Школа танцев с групповыми и индивидуальными занятиями."]
]$records$::jsonb) loop
 source := z->>1;
 src := jsonb_build_object('source',source,'type',coalesce(z->>7,'official'),'checked',checked);
 if (z->>6)::boolean then
   select id into strict cid from centers where name=z->>0 and publication='published';
 else
   if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or
    lower(split_part(website,'/',3))=lower(split_part(source,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
    insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,coalesce(z->3->0->>1,'Ташкент'),source,'manual','Possible duplicate 042',checked) on conflict do nothing;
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

update branches set phone=coalesce(phone,'+998 55 055 27 00'), provenance=coalesce(provenance,'{}')||'{"phone_checked":"2026-12-24"}'
where center_id=(select id from centers where name='Registon') and source_url in (
'https://rgn.uz/andijon-registon/',
'https://rgn.uz/bagdod-registon/',
'https://rgn.uz/bulungur-registon/',
'https://rgn.uz/buxoro-registon/',
'https://rgn.uz/chilonzor-algoritm/',
'https://rgn.uz/chilonzor/',
'https://rgn.uz/chorsu-registon/',
'https://rgn.uz/dagbitski-registon/',
'https://rgn.uz/denov-registon/',
'https://rgn.uz/drujba-registon/',
'https://rgn.uz/guliston-registon/',
'https://rgn.uz/jizzax-registon/',
'https://rgn.uz/kattaqorgon-registon/',
'https://rgn.uz/kitob-registon/',
'https://rgn.uz/mirzo-ulugbek-buyuk-ipak-yoli/',
'https://rgn.uz/namangan-registon/',
'https://rgn.uz/navoiy-registon/',
'https://rgn.uz/nukus-registon/',
'https://rgn.uz/nurafshon-registon/',
'https://rgn.uz/olmaliq-registon/',
'https://rgn.uz/olmazor-registon/',
'https://rgn.uz/qarshi-registon/',
'https://rgn.uz/qibray-registon/',
'https://rgn.uz/qoyliq-registon/',
'https://rgn.uz/registon-mega/',
'https://rgn.uz/registon-yakkasaroy/',
'https://rgn.uz/rishton-registon/',
'https://rgn.uz/risoviy-registon/',
'https://rgn.uz/samarqand-narpay-registon/',
'https://rgn.uz/sergeli-registon/',
'https://rgn.uz/shahrisabz-registon/',
'https://rgn.uz/shayxontohur-registon/',
'https://rgn.uz/termiz-registon/',
'https://rgn.uz/uchtepa-academy/',
'https://rgn.uz/uchtepa-hokimiyat/',
'https://rgn.uz/uchtepa-lutfi/',
'https://rgn.uz/yangiyol-registon/',
'https://rgn.uz/yashnabod-registon/',
'https://rgn.uz/yunusobod-academy-registon/',
'https://rgn.uz/yunusobod-sampi/',
'https://rgn.uz/yunusobod-sayram/',
'https://rgn.uz/yunusobod-setor/',
'https://rgn.uz/yunusobod-shahriston/',
'https://rgn.uz/yunusobod-shohsaroy/');
update centers set phone='+998 55 055 27 00' where name='Registon' and phone is null;
update branches set phone=coalesce(phone,case when city='Самарканд' then '+998 95 778 00 25' else '+998 78 120 00 25' end),
 hours=coalesce(hours,case when city='Самарканд' then 'Пн–Пт 09:00–19:00, Сб 09:00–17:00' else 'Пн–Пт 09:00–20:00, Сб 09:00–18:00' end)
 where center_id=(select id from centers where name='SkyChess Academy') and address in ('Киёт, 65А, 3 этаж','Фирдавсий, 18А');
insert into course_sites(course_id,branch_id,source_url,checked_on)
 select c.id,b.id,b.source_url,'2026-12-24' from courses c join branches b using(center_id) join centers z on z.id=c.center_id
 where c.branch_id is null and ((z.name='Inter Nation English School' and b.source_url in ('https://inter-nation.uz/ru/location/samarqand-dagbitskiy','https://inter-nation.uz/en/location/andijan') and c.title in ('Английский язык','IELTS-X'))
 or (z.name='SkyChess Academy' and c.title='Шахматы' and b.source_url='https://sky-chess.uz/filiallar?lang=ru'))
 on conflict do nothing;
-- Preserve the provenance and original dates of the public catalog imported on December 22.
update courses set program_source=coalesce(price_source,provenance->'sources'->>0)
 where program_source is null and provenance->>'checked_at'='2026-12-22'
 and provenance->'sources'->>0 like 'https://%' and publication='published';
update centers set official_source=coalesce(official_source,provenance->'sources'->>0),verified_on=coalesce(verified_on,date '2026-12-22')
 where provenance->>'checked_at'='2026-12-22' and provenance->'sources'->>0 like 'https://%' and publication='published' and verification='verified';
insert into center_leads(name,locality,category_slug,source_url,origin,evidence,checked_on)
 values('Mars IT School','Ташкент, Шевченко, 24/1','it','https://marsit.uz/ru/minor','manual','Адрес из старого перечня отсутствует в меню филиалов. Проверить, переезд или дополнительная площадка.','2026-12-24')
 on conflict do nothing;

insert into cc.migrations(version,checksum) values ('042','e699e7a5997058a15e9d7981bbd9f6ee7b8b484fd221e195e5bc77c754cd947d');
commit;

begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='032' and checksum='5bb2b96427ccdf82f97b707372d1bf4ab6f93b269d0ee4aded016667f630f273')
 or exists(select from cc.migrations where version='033') then raise exception 'Unexpected migration order'; end if;
end $$;
-- Coordinates from the school's own campus links. Sonata lists several monthly
-- plans for individual lessons. Only the entry plan is priced here.
do $$
declare z jsonb; b jsonb; c jsonb; cid uuid; bid uuid; cat bigint; src jsonb; verified constant date:=date '2026-12-24';
begin
for z in select value from jsonb_array_elements($studios$[
["Thompson International School","https://thompson.uz/","+998 55 555 55 00",[["Shomahmudov 128, Jararyq MFY","Ташкент","Шайхантахур",41.330039,69.201143],["Oltinsoy 5V","Ташкент","Алмазар",41.358269,69.239614],["Yunusota, 19-kvartal","Ташкент","Юнусабад",41.372882,69.310131],["Beshchinor mahallasi","Ташкент","Чиланзар",41.289585,69.218958],["Faqiriy 5-tor ko‘cha 24V","Ташкент","Учтепа",41.306174,69.176984],["Furqat mahallasi","Наманган",null,41.005697,71.629107],["Lev Tolstoy 14A","Навои",null,40.092979,65.382341]],[["science","Среднее образование на английском языке"],["uni","Подготовка к поступлению в университет"]]],
["Sonata","https://sonataschool.uz/","+998 20 000 30 40",[["Мукими 46А, цокольный этаж","Ташкент"]],[["singing","Вокал · тариф «Пьеса»",920000,"month","4 × 60 мин + 4 самостоятельных занятия",null,true],["guitar","Гитара · тариф «Пьеса»",920000,"month","4 × 60 мин + 4 самостоятельных занятия",null,true],["piano","Фортепиано · тариф «Пьеса»",920000,"month","4 × 60 мин + 4 самостоятельных занятия",null,true],["drums","Ударные · тариф «Пьеса»",920000,"month","4 × 60 мин + 4 самостоятельных занятия",null,true],["violin","Скрипка · тариф «Пьеса»",920000,"month","4 × 60 мин + 4 самостоятельных занятия",null,true]]],
["City Chess","https://citychess.uz/","+998 90 966 31 32",[["Тараса Шевченко, 24","Ташкент",null,null,null,"Пн–Сб 10:00–19:00"]],[["chess","Шахматы в группе",160000,"lesson","60 мин"],["chess","Индивидуальные шахматы",250000,"lesson","60 мин"],["chess","Шахматы · Супер-группа",2400000,"course","36 часов"]]],
["TT Club","https://ttclub.uz/","+998 97 738 86 66",[["Махтумкули, 105Г","Ташкент"]],[["table-tennis","Настольный теннис · дети и начинающие",null,null,"90 мин","Вт, Чт 17:00–18:30"],["table-tennis","Настольный теннис · взрослые",null,null,"120 мин","Вт, Чт 18:30–20:30",null,"adults"]]]
]$studios$::jsonb) loop
 if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or lower(split_part(website,'/',3))=lower(split_part(z->>1,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
  insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,z->3->0->>1,z->>1,'manual','Check duplicate 033',verified) on conflict do nothing;
  continue;
 end if;
 src=jsonb_build_object('type','official','source',z->>1,'checked',verified);
 insert into centers(name,website,phone,publication,verification,official_source,verified_on,provenance)
 values(z->>0,z->>1,z->>2,'published','verified',z->>1,verified,src) returning id into cid;
 for b in select value from jsonb_array_elements(z->3) loop
 insert into branches(center_id,address,city,district_id,lat,lon,hours,source_url,publication,provenance,territory_id)
 values(cid,b->>0,b->>1,(select id from districts where name=b->>2 and city=b->>1),(b->>3)::numeric,(b->>4)::numeric,b->>5,z->>1,'published',src,
 (select id from territories where name=b->>1 and kind='city')) returning id into bid;
 end loop;
 for c in select value from jsonb_array_elements(z->4) loop
 select id into strict cat from categories where slug=c->>0 and publication='published';
 insert into courses(center_id,category_id,title,program_source,branch_id,duration_text,schedule,trial,age_group,price_status,price_min,price_max,price_currency,payment_period,price_source,price_checked_at,publication,provenance)
 values(cid,cat,c->>1,z->>1,case when jsonb_array_length(z->3)=1 then bid end,c->>4,c->>5,(c->>6)::boolean,c->>7,
 case when c->>2 is null then 'auto_found' else 'confirmed' end,(c->>2)::int,(c->>2)::int,'UZS',c->>3,
 case when c->>2 is not null then z->>1 end,case when c->>2 is not null then verified end,'published',src);
 end loop;
end loop;
end $$;
insert into cc.migrations(version,checksum) values ('033','0de66b254443350d63a0da2059c36c8dd3be514d0a25e759fe6b0a4e7e978411');
commit;

begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='031' and checksum='62c5c925b79b04f911f63e2fde1b253ca67612195688b3424c0ce0164fe76f37')
 or exists(select from cc.migrations where version='032') then raise exception 'Unexpected migration order'; end if;
end $$;
-- Named outlets without a verified street number are identified by their published location label.
insert into territories(id,parent_id,kind,name,source_url,checked_on)
select (x->>1)||'-town',x->>1,'settlement',x->>0,x->>2,'2026-12-24'
from jsonb_array_elements($towns$[
["Денау","r8d5","https://gov.uz/oz/denov/pages/about"],
["Китаб","r4d6","https://api-portal.gov.uz/uploads/3216060d-80dc-3c85-b7f5-273a8bfc7756_media_.pdf#page=15"],
["Булунгур","r7d1","https://api-portal.gov.uz/uploads/136/2025/10/23/865977e8-75da-cc91-6542-a10c6d5ed384_media_.pdf#page=25"],
["Багдад","r11d2","https://gov.uz/oz/adliya/sections/view/2828"],
["Дахбед","r7d0","https://gov.uz/oz/samarqand/news/view/130429"],
["Риштан","r11d7","https://gov.uz/oz/adliya/sections/view/2830"],
["Пайтуг","r1d6","https://digital.gov.uz/oz/izboskan/guides"],
["Назарбек","r10d6","https://kengash.gov.uz/zangiota/news/65013"]
]$towns$::jsonb) x;

create table public.course_sites(
 course_id uuid references courses(id) on delete cascade,
 branch_id uuid references branches(id) on delete cascade,
 source_url text not null check(source_url ~ '^https://[^[:space:]]+$'),
 checked_on date not null,
 primary key(course_id,branch_id)
);
alter table course_sites enable row level security;
revoke all on course_sites from public,anon,authenticated;
grant select on course_sites to anon,authenticated;
grant insert,update,delete on course_sites to authenticated;
create policy site_view on course_sites for select using(exists(
 select from public.courses c join public.branches b on b.center_id=c.center_id
 where c.id=course_id and b.id=course_sites.branch_id and c.branch_id is null and c.publication='published' and b.publication='published'));
create policy site_manage on course_sites for all to authenticated using(cc.has_role('admin')) with check(cc.has_role('admin') and exists(
 select from public.courses c join public.branches b on b.center_id=c.center_id
 where c.id=course_id and b.id=course_sites.branch_id and c.branch_id is null));
create function public.course_locations() returns table(id uuid,locations jsonb) language sql stable security invoker set search_path='' as $$
 select course_id,jsonb_agg(jsonb_build_object('id',branch_id,'source',source_url,'checked',checked_on) order by branch_id)
 from public.course_sites group by course_id
$$;
revoke all on function public.course_locations() from public;
grant execute on function public.course_locations() to anon,authenticated;

do $$
declare z jsonb; b jsonb; c jsonb; cid uuid; bid uuid; bids uuid[]; cat bigint; src jsonb; verified constant date:=date '2026-12-24';
begin
for z in select value from jsonb_array_elements($records$[
["Grand Ta’lim","https://grandtalim.uz/","+998 71 207 80 40",[["Muxbir ko'chasi, 4D-uy","Ташкент","Алмазар","+998 (55) 506-13-21","Du–Sh · 9:00–20:00"],["So'galli ota ko'chasi, 5-uy","Ташкент","Чиланзар","+998 (55) 520-13-21","Du–Sh · 9:00–20:00"],["Yangi Sergeli ko'chasi, 5-uy","Ташкент","Сергели","+998 (55) 517-13-21","Du–Sh · 9:00–20:00"],["Qoratosh dahasi, 2-uy","Ташкент","Шайхантахур","+998 (55) 516-13-21","Du–Sh · 9:00–20:00"],["Nazarbek ko'chasi, 13A-uy","Назарбек",null,"+998 (55) 503-13-21","Du–Sh · 9:00–20:00"],["Yangishahar ko'chasi, 3-uy","Ташкент","Юнусабад","+998 (55) 517-13-23","Du–Sh · 9:00–20:00"],["Shukrona ko'chasi, 18-uy, O'rta MFY","Зангиатинский район",null,"+998 (55) 517-13-20","Du–Sh · 9:00–20:00"],["Mir Said Baraka ko'chasi, 40-uy","Самарканд",null,"+998 (55) 510-13-20","Du–Sh · 9:00–20:00"],["Amir Umarxon ko'chasi, 24-uy","Андижан",null,"+998 (55) 506-13-22","Du–Sh · 9:00–20:00"],["Xamrox ko'chasi, 76-uy, Obi Hayot MFY","Наманган",null,"+998 (55) 516-13-23","Du–Sh · 9:00–20:00"],["Ch. Azimov ko'chasi, 50-uy, Alisher Navoiy MFY","Пайтуг",null,"+998 (55) 506-13-23","Du–Sh · 9:00–20:00"],["Furqat ko'chasi, 157B, 2-qavat","Коканд",null,"+998 (55) 517-13-22","Du–Sh · 9:00–20:00"]],[["arabic","Арабский язык"],["english","Английский A1–IELTS"],["russian","Русский A1–B2"],["turkish","Турецкий язык"],["preschool","Bolajon"],["mental","Ментальная арифметика"],["calligraphy","Каллиграфия"],["speech","Логопед"],["math","Математика"],["entrance","Abituriyent"],["computer","Компьютерная грамотность"],["3d","3ds Max"],["interior","Архитектура и интерьер",3],["photo","Мобилография"],["cooking","Latofat maktabi"]],"https://grandtalim.uz/pages/filiallar.html","https://grandtalim.uz/pages/kurslar.html"],
["United IT Clubs","https://uitc.uz/","+998 91 218 00 08",[["Davlatobod, Umid MFY, G‘alaba 1","Наманган"]],[["computer","Foundation",null,"1–2 месяца"],["ai","AI",null,"3 месяца"],["editing","YouTube",null,"3 месяца"],["full-stack","Fullstack",null,"6 месяцев"]]],
["Academy of Arabic","https://academy-of-arabic.uz/","+998 78 113 63 43",[["Laylitugon 1","Ташкент","Шайхантахур",null,"Du–Sh 9:00–20:00"]],[["arabic","Арабский с нуля · фонетика"],["arabic","Арабская грамматика"],["arabic","Арабский для детей"],["arabic","Онлайн-фонетика",null,"28 видеоуроков","online"]]],
["LogoStep","https://logostep.uz/","+998 95 848 46 48",[["Сергели-I, 32","Ташкент","Сергели",null,"Пн–Пт 09:00–20:00, Сб 09:00–18:00, Вс 10:00–17:00"]],[["speech","Логопедия и дефектология"],["development","Нейропсихология"],["development","Сурдопедагогика"]]],
["ZADE Academy","https://zade.academy/","+998 93 395 20 40",[["Осие, 40","Ташкент","Юнусабад"]],[["drawing","Fashion Illustration"],["painting","Академический рисунок и живопись"],["drawing","Детское рисование"]]]
]$records$::jsonb) loop
 if exists(select from centers where lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(z->>0,'[^[:alnum:]]','','g')) or lower(split_part(website,'/',3))=lower(split_part(z->>1,'/',3)) or regexp_replace(phone,'[^0-9]','','g')=regexp_replace(z->>2,'[^0-9]','','g')) then
  insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values(z->>0,z->3->0->>1,z->>1,'manual','Check duplicate 032',verified) on conflict do nothing;
  continue;
 end if;
 src=jsonb_build_object('type','official','source',z->>1,'checked',verified);
 insert into centers(name,website,phone,publication,verification,official_source,verified_on,provenance)
 values(z->>0,z->>1,z->>2,'published','verified',z->>1,verified,src) returning id into cid;
 bids='{}';
 for b in select value from jsonb_array_elements(z->3) loop
 insert into branches(center_id,address,city,district_id,phone,hours,source_url,publication,provenance,territory_id)
 values(cid,b->>0,b->>1,(select id from districts where name=b->>2 and city=b->>1),b->>3,b->>4,coalesce(z->>5,z->>1),'published',src,
 (select id from territories where name=b->>1 and kind in ('city','district','settlement'))) returning id into bid;
 bids=array_append(bids,bid);
 end loop;
 for c in select value from jsonb_array_elements(z->4) loop
 select id into strict cat from categories where slug=c->>0 and publication='published';
 insert into courses(center_id,category_id,title,program_source,branch_id,duration_text,format,price_status,publication,provenance)
 values(cid,cat,c->>1,coalesce(z->>6,z->>1),bids[1+(c->>2)::int],c->>3,c->>4,'auto_found','published',src);
 end loop;
end loop;
for b in select value from jsonb_array_elements($addresses$[
["Termiz shahar 2-son texnikumi","Термез","A. Navoiy 75","+998 95 095 28 28","https://surartexnikum.uz/texnikum-haqida/pasport-va-rekvizitlar/"],
["Chimboy tuman texnikumi","Чимбайский район","Qarajan Batir 75",null,"https://chimboy-texnikum.uz/uz"]
]$addresses$::jsonb) loop
 insert into branches(center_id,territory_id,city,address,phone,source_url,publication,provenance)
 select id,admission_area,b->>1,b->>2,b->>3,b->>4,'published',jsonb_build_object('checked',verified,'source',b->>4)
 from centers z where z.name=b->>0 and admission_area is not null and not exists(select from branches where center_id=z.id);
end loop;
select id into cid from centers where name='Registon' and official_source='https://www.registan-edu.uz/samarqand';
if cid is not null then
 insert into courses(center_id,title,category_id,program_source,publication,price_status,provenance)
 select cid,v.title,t.id,'https://rgn.uz/filiallar/','published','auto_found',jsonb_build_object('checked',verified,'type','official')
 from (values ('english','General English'),('entrance','Abituriyent fanlar'),('science','Majburiy fanlar')) v(slug,title)
 join categories t on t.slug=v.slug and t.publication='published'
 where not exists(select from courses where center_id=cid and title=v.title);
 for b in select value from jsonb_array_elements($outlets$[
["https://rgn.uz/yunusobod-shohsaroy/","Ташкент","Yunusobod – Shohsaroy","Юнусабад",null],
["https://rgn.uz/yunusobod-setor/","Ташкент","Yunusobod – Setor","Юнусабад",null],
["https://rgn.uz/uchtepa-lutfi/","Ташкент","Uchtepa – Farxadskiy","Учтепа",null],
["https://rgn.uz/uchtepa-academy/","Ташкент","Uchtepa – Academy","Учтепа",null],
["https://rgn.uz/yunusobod-sampi/","Ташкент","Yunusobod – Sampi","Юнусабад",null],
["https://rgn.uz/registon-yakkasaroy/","Ташкент","Yakkasaroy – Registon","Яккасарай",null],
["https://rgn.uz/registon-mega/","Ташкент","Yunusobod – Mega","Юнусабад",null],
["https://rgn.uz/yunusobod-sayram/","Ташкент","Yunusobod – Sayram","Юнусабад",null],
["https://rgn.uz/yunusobod-shahriston/","Ташкент","Yunusobod – Shahriston","Юнусабад",null],
["https://rgn.uz/mirzo-ulugbek-buyuk-ipak-yoli/","Ташкент","Mirzo Ulug‘bek – Buyuk Ipak Yo‘li","Мирзо-Улугбек",null],
["https://rgn.uz/chilonzor/","Ташкент","Chilonzor – Registon","Чиланзар",null],
["https://rgn.uz/registan-lc-universam/","Ташкент","Yunusobod – Universam","Юнусабад","Универсам, рынок"],
["https://rgn.uz/uchtepa-hokimiyat/","Ташкент","Uchtepa – Hokimiyat","Учтепа",null],
["https://rgn.uz/chilonzor-algoritm/","Ташкент","Chilonzor – Algoritm","Чиланзар",null],
["https://rgn.uz/qoyliq-registon/","Ташкент","Qo‘yliq – Registon",null,null],
["https://rgn.uz/sergeli-registon/","Ташкент","Sergeli – Registon","Сергели",null],
["https://rgn.uz/olmazor-registon/","Ташкент","Olmazor – Registon","Алмазар",null],
["https://rgn.uz/shayxontohur-registon/","Ташкент","Shayxontohur – Registon","Шайхантахур",null],
["https://rgn.uz/yashnabod-registon/","Ташкент","Yashnabod – Registon","Яшнабад",null],
["https://rgn.uz/chorsu-registon/","Ташкент","Chorsu – Registon",null,null],
["https://rgn.uz/drujba-registon/","Ташкент","Drujba – Registon",null,null],
["https://rgn.uz/yunusobod-academy-registon/","Ташкент","Yunusobod Academy – Registon","Юнусабад",null],
["https://rgn.uz/qibray-registon/","Кибрайский район","Qibray – Registon",null,null],
["https://rgn.uz/yangiyol-registon/","Янгиюль","Yangiyo‘l – Registon",null,null],
["https://rgn.uz/nurafshon-registon/","Нурафшон","Nurafshon – Registon",null,null],
["https://rgn.uz/chirchiq-registon/","Чирчик","Chirchiq – Registon",null,"Дехканский рынок, Texnomart"],
["https://rgn.uz/olmaliq-registon/","Алмалык","Olmaliq – Registon",null,null],
["https://rgn.uz/guliston-registon/","Гулистан","Guliston – Registon",null,null],
["https://rgn.uz/namangan-registon/","Наманган","Namangan – Registon",null,null],
["https://rgn.uz/andijon-registon/","Андижан","Andijon – Registon",null,null],
["https://rgn.uz/fargona-registon/","Фергана","Farg‘ona – Registon",null,"Теракмозор"],
["https://rgn.uz/rishton-registon/","Риштан","Rishton – Registon",null,null],
["https://rgn.uz/bagdod-registon/","Багдад","Bag‘dod – Registon",null,null],
["https://rgn.uz/risoviy-registon/","Риштанский район","Risoviy – Registon",null,null],
["https://rgn.uz/buxoro-registon/","Бухара","Buxoro – Registon",null,null],
["https://rgn.uz/navoiy-registon/","Навои","Navoiy – Registon",null,null],
["https://rgn.uz/jizzax-registon/","Джизак","Jizzax – Registon",null,null],
["https://rgn.uz/bulungur-registon/","Булунгур","Bulung‘ur – Registon",null,null],
["https://rgn.uz/samarqand-pavarot-registon/","Самарканд","Samarqand Pavarot – Registon",null,"Рудаки, 234"],
["https://rgn.uz/samarqand-narpay-registon/","Нарпайский район","Samarqand Narpay – Registon",null,null],
["https://rgn.uz/kattaqorgon-registon/","Каттакурган","Kattaqo‘rg‘on – Registon",null,null],
["https://rgn.uz/dagbitski-registon/","Дахбед","Dagbitski – Registon",null,null],
["https://rgn.uz/qarshi-registon/","Карши","Qarshi – Registon",null,null],
["https://rgn.uz/kitob-registon/","Китаб","Kitob – Registon",null,null],
["https://rgn.uz/shahrisabz-registon/","Шахрисабз","Shahrisabz – Registon",null,null],
["https://rgn.uz/termiz-registon/","Термез","Termiz – Registon",null,null],
["https://rgn.uz/denov-registon/","Денау","Denov – Registon",null,null],
["https://rgn.uz/urganch-registon/","Ургенч","Urganch – Registon",null,"Yangi Shovot yo‘li"],
["https://rgn.uz/nukus-registon/","Нукус","Nukus – Registon",null,null]
 ]$outlets$::jsonb) loop
 -- Pavarot may refer to the imported Rudaki address. Keep it out of branch counts until confirmed.
 if b->>1='Самарканд' then
   insert into center_leads(name,locality,source_url,origin,evidence,checked_on) values('Registon',b->>2,b->>0,'manual','Check against Rudaki 234',verified) on conflict do nothing;
   continue;
 end if;
 select id into bid from branches where center_id=cid and city=b->>1 and (address=coalesce(b->>4,b->>2) or source_url=b->>0) and publication='published';
 if bid is null and b->>4 is null then
  insert into branches(center_id,address,city,district_id,territory_id,source_url,publication,provenance)
  values(cid,b->>2,b->>1,(select id from districts where name=b->>3 and city=b->>1),(select id from territories where name=b->>1 and kind in ('district','city','settlement')),b->>0,'published',jsonb_build_object('checked',verified,'precision','label','source',b->>0)) returning id into bid;
 end if;
 if bid is not null then
  insert into course_sites(course_id,branch_id,source_url,checked_on)
  select id,bid,b->>0,verified from courses where center_id=cid and branch_id is null and publication='published'
   and title in ('General English','IELTS','CEFR','Abituriyent fanlar','Majburiy fanlar') and price_min is null and price_max is null and schedule is null
   and program_source in ('https://rgn.uz/filiallar/','https://www.registan-edu.uz/samarqand') on conflict do nothing;
 end if;
 end loop;
end if;
end $$;

-- Partner status or a past registry listing alone cannot establish a current offer.
insert into center_leads(name,locality,category_slug,origin,confidence,source_url,checked_on,evidence)
select x->>0,x->>1,'ielts','registry','listed','https://www.britishcouncil.uz/en/exam/ielts/partnership/programme','2026-12-24','Registration partner only. Verify teaching and location.'
from jsonb_array_elements($partners$[
["Westminster International University in Tashkent","12 Istiqbol street, Tashkent 100047"],
["Target Education","24A Sebzar street, Tashkent"],
["Express IELTS","99 A, Amir Temur street, Tashkent"],
["Inha University in Tashkent","9, Ziyolilar street, M. Ulugbek district, 100170 Tashkent"],
["King's Academy","Kashgar massif (C-4), Yunusabad district, Tashkent 100017"],
["Vosiq International School","4th Drive street, Domrabad, Tashkent"],
["Prime Coach","4, Yakub Kolbasa, Tashkent"],
["Thompson School","Furkat Street 15/2, Tashkent"],
["British Management University","Mirzo Bobur, Amir Temur Mahalla 35, Tashkent"],
["TEAM University in Tashkent","Temur Malik street 146, 100050, Tashkent"],
["Teshaev's Premium IELTS Courses","8A, Afrosiyob street, Tashkent"],
["University of World Economy and Diplomacy","54 Mustakillik Avenue, Tashkent 1000007"],
["International Agriculture University","2, University street, Tashkent"],
["Salomov's School","1 Kuylyuk street, 66B, 6, Mirabad district, Tashkent"],
["University of Digital Economics and Agrotechnologies","Boshlik street, Yakkasaray district, Tashkent"],
["Profi Education","Abu Suleyman Banokatiy Street 17, 100001, Mirobod district, Tashkent"],
["RIKS Education Centre","2 floor of Atrium Business Centre, Mirobod district, Tashkent"],
["Tashkent State University of Economics","49, Islam Karimov street, 100066, Tashkent"],
["Richmond School","38, Karasuv, 100014, Tashkent"],
["Merit School","111, Keles Yuli street, Tashkent"],
["National Research University ''Tashkent Institute of Irrigation and Agricultural Mechanisation Engineers''","39, Kari Niyazi street, Tashkent city, Uzbekistan 100000"],
["Kimyo International University in Tashkent","15, Shota Rustaveli, Tashkent"],
["Bek School","66, Said Baraka street, Tashkent"],
["Osiyo Bilim","19, Y-Abad district, 12, Tashkent"],
["Sehriyo School","Saidov street, 5"],
["Registan LC","Shota Rustaveli 53, Tashkent"],
["Andijan Development Centre","10, A.Haydarov street, Andijan"],
["English Life","11B, Milliy Tiklanish str., 170100, Andijan"],
["Proper English School","151, Boburshokh street, 170100, Andijan"],
["Andijan State Institute of Foreign Languages","Andijan city, Boburshokh street 5"],
["Bukhoro Javohiri","Zarafshan city, Industrial zone"],
["Jizzakh State Pedagogical University named after Abdulla Kadyri","4, Sharaf Rashidov Street, 130100, Jizzakh"],
["Best LC","15, 2 ''Sayiljoyi'' mahalla, Jizzakh"],
["Head Start School","89 Xalqlar Dustligi street, Jizzakh"],
["Denau Institute of Entrepreneurship and Pedagogy","360, Sharof Rashidov street"],
["Learning Skills Lab","23 Boburshoh Street, Namangan"],
["Stanford LC","7 Alisher Navoi street, Charkat district, Namangan"],
["Alpha School","To'qqizbuloq 9A"],
["Nukus State Pedagogical Institute named after Ajiniyaz","P. Seitov street, Nukus"],
["Intellect Cross","6-A P. Seitov street, Nukus"],
["Newcastle NC","33/1 Dustnazarova street, Nukus"],
["Stanford LC","35, Dustanazarova street, Nukus"],
["Compact Agency Progress","243 Rukakiy str., Samarkand"],
["Apex Language School","7 University street, Samarkand"],
["Leader Academy","83, Mir Said Baraka street, Samarkand"],
["HDP - Ta'lim Tashkiloti","591 Pahlavon Mahmud street, Urgench"],
["Data Union","3 V Fayazova street, Urgench"],
["Xorazm Ilm Ziyo","79, Khiva street, Urgench"],
["One Step for Future","GRP Karakul"]
]$partners$::jsonb) x on conflict do nothing;
insert into center_leads(name,locality,category_slug,origin,confidence,source_url,checked_on,evidence)
select x->>0,x->>1,'vocational','registry','listed','https://digital.gov.uz/oz/ssv/pages/abu-ali-ibn-sino-nomidagi-jamoat-texnikumlari','2026-12-24','Legal address as of 2025-02-07. Verify campus and current courses.'
from jsonb_array_elements($colleges$[
["Ellikqal'a Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","231601, Qoraqalpog‘iston Respublikasi, Ellikqal'a tumani, Bo‘ston MFY, X. Do‘stligi ko’chasi 2 uy."],
["Shahrisabz Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Qashqadaryo viloyati, Shahrisabz shahar, Tutzor MFY, Ipak yo'li ko'chasi 1-uy."],
["Sergeli Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100198, Toshkent shahar, Sergeli tumani, Qo’yliq-5, A.Shermatov ko’chasi 252 uy."],
["Denov Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Surxondaryo viloyati, Denov tumani, Yangiariq mahallasi, Kelajagi buyuk kuchasi ko’chasi 1 uy."],
["Pop Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","206928804,Namangan viloyati,  Pop  tumani, Paxtakor ko’chasi 11-uy."],
["Dehqonobod  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Qashqadaryo viloyati Dehqonobod tumani Bo'ston MFY"],
["Muborak Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Muborak Tuman Quruvchilar Mahallasi"],
["Olmaliq Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","110105, Toshkent viloyati,Olmaliq shaxar, Chambil mfm 6\\1 kichik noxiya."],
["Yangiyo'l Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","112000,Toshkent viloyati, Yangiyo'l shahri, Yangi hayot MFY, Sohibkor ko’chasi 1-A uy."],
["Angren Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","110200, Toshkent viloyati, Angren shahri, Amir Temur koʻchasi 59-uy"],
["Namangan Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Namangan Shahar Obi hayot MFY Usmon Nosir ko'chasi- 14 uy"],
["Sho‘rchi Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","191501, Surxondaryo viloyati, Sho‘rchi tumani, Ko‘klam mahallasi. Mustaqillik ko’chasi 12 uy."],
["1-son Abu Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100043, Toshkent shahar, Chilonzor tumani, Chilonzor \"E\" mavze"],
["Ishtixon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Samarqand Viloyati, Ishtixon shaxar, Kattaqo'rg'on ko'chasi,  41- uy."],
["2-Namangan Abu Ali ibn Sino nomidagi Jamoat salomatligi texnikumi","Namangan shahar.Yangi Namangan tumani Go'zal dahasi 14- uy."],
["Rishton Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100315, Farg'ona viloyati, Rishton shahri, Amir Temur ko’chasi 285a uy."],
["Baliqchi Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Andijon viloyati, Baliqchi tumani, Sirmoq MFY, Yettiqashqa ko’chasi 47-uy"],
["Norin Abu Ali ibn Sino nomidagi Jamoat salomatligi texnikumi","Xaqqulobod shahar Beruniy ko'chasi 48- uy."],
["Chortoq Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Chortoq shahar, A.Navoiy MFY, A.Navoiy ko'chasi 5 uy."],
["Zomin Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Jizzax viloyati, Zomin tumani, Kattabog' MFY, Musatqaillik ko'chasi 79- uy."],
["Samarqand Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Samarqand shahar Alpomish ko'chasi 11 uy"],
["So'zangaron Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Samarqand shahar Xo'ja Axrori Vali ko'chasi 21 uy"],
["Nukus Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","230100, Nukus shahar, A.Dosnazarov ko’chasi 114 uy."],
["Guliston Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","120100, Sirdaryo viloyati, Gulisron shahar,Obod Yurt MFY, Ibn Sino ko’chasi 14 uy."],
["Sherobod Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","733100, Surxondaryo viloyati Sherobod tymani, Navro’z ko’chasi 4/6 uy"],
["To`rtko`l Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","231200, Qoraqalpog`iston Respublikasi, To`rtko`l tumani, Yangiobod MFY, Nukus ko`chasi 32 uy."],
["Qo'rg'ontepa Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","170700, Andijon viloyati, Qo'rg'ontepa tuman, A.Jomiy MFY, Andijon ko’chasi 15 uy."],
["Siyob Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","140120 Samarqand shahri Rudaki  ko’chasi 190 uy"],
["Sirdaryo  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","120600, Sirdaryo viloyati,Sirdaryo tumani,Ziyokor shaxar,     9 may  ko’chasi 9 uy."],
["Afshona Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","706200, Buxoro viloyati, Peshku tumani, Ibn Sino MFY Afshona qishlog`i  1-uy."],
["Beshariq Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Farg'ona viloyati, Beshariq shahri, Oltin Vodiy ko’chasi 169  uy."],
["Termiz  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","876102, Termiz shahar, Do'stlik MFY, Koshiy ko’chasi 6uy."],
["Bekobod Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","110500, Toshkent  viloyati, Bekobod shahar,Turkiston  MFY, G`ofur g`ulom ko’chasi"],
["Xatirchi Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Xatirchi tumani, Yangirabod shaharchasi, Mustaqillik MFY."],
["Sariosiyo Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","191000 Sariosiyo tuman Shoxjahon mahallasi 1-uy"],
["Buvayda Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","151800, Farg'ona viloyati, Buvayda tumani, Tarrachi MFY,Tadbirkorlar ko'chasi 15 uy."],
["Qo'qon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","150700, Farg'ona viloyati, Qo'qon shahar, Sarboz ko’chasi 41 uy."],
["Asaka Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Andijon viloyati, Asaka tumani, Hamdo'stlik mahallasi, Binokor    ko’chasi 1- a uy."],
["G'allaorol Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Jizzax viloyati, G'allaorol tumani, Mustaqillik ko'chasi 36 uy."],
["Buxoro Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","201511884 Buxoro viloyati, Buxoro sh. Namozgoh ko'chasi, 50-uy"],
["Qorako'l  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","200400, Buxoro viloyati, Qorako'l tumani, Eski qal'a MFY Eski qal'a ko'chasi  1-uy."],
["Xo'jaobodAbu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Xo‘jaobod tumani «Solpi» MFY. Shifokorlar ko‘chasi 4-uy"],
["Andijon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","710019, Andijon shahar, Bobur shohko'cha, 28 uy"],
["Do`stlik Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Jizzax viloyati, Do`stlik tumani, Mevazor MFY,Mevazor k, 13 uy."],
["Zangiota Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Toshkent viloyati,Zangiota tumani,Tarnov MFY,Shifokorlar ko'chasi,15 uy"],
["Payariq Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","141301 Payariq tumani Samarqand ko‘chasi 42 uy"],
["Jizzax Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Jizzax shahar.Sharof Rashidov shox ko’chasi. 216 uy."],
["Chust Abu Ali ibn Sino nomidagi Jamoat salomatligi texnikumi","Chust shahar Baynalminal  ko'chasi 93- uy."],
["Hamshiralar akademiyasi davlat muassasasi","100115, Toshkent shahar, Chilonzor tumani, Nurxon ko`chasi 16 uy."],
["Navoiy Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","210100, Navoiy shahar S.Ayniy ko'chasi 1-uy"],
["Urgut Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","141600, Samarqand  viloyati, Urgut shahar, Pochvon ko’chasi"],
["Pastdarg'om  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","140530, Pastdarg’om tumani Olmazor mahallasi G’ulbaqishlog’i."],
["Qo'ng'irot  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","230600,Qoraqalpog‘iston Respublikasi Qo‘ng‘irot tumani Xanjap MFY Sadiqlik ko‘chasi 11 uy"],
["Bo`ston Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100198, Andijon viloyati, Bo`ston tumani, O`rta Shaxrixon MFY, Shokirboy ko’chasi 27 uy."],
["Kosonsoy Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Namangan viloyati, Kosonsoy tumani, Gulobod MFY, Me'mor ko'chasi  103 uy."],
["2-son Marg'ilon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","151100 Farg'ona viloyati, Marg'ilon shahar, B.Marg'iloniy 500 uy"],
["Zarafshon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Navoiy viloyati, Zarafshon shahri,Xalqlar do'stligi ko'chasi  10-chichik tuman 1-uy."],
["Kattaqo`rg`on Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Kattaqo`rg`on shahar Umar Xayyom 221 uy"],
["1-son Marg'ilon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","151100 Farg'ona viloyati, Marg'ilon shahar, Shifokor ko'chasi 20 uy"],
["Farg'ona tumani  Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Farg'ona viloyati, Farg'ona tumani, Bahor MFY, Bahor ko'chasi  149 uy."],
["Farg'ona shahar Abu Ali ibn Sino nomidagi Jamoat salomatligi texnikumi","151100, Farg’ona shahar S.A.Temur ko’chasi 65a"],
["Qarshi Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100180, Qashqadaryo  viloyati, Qarshi shahri,  Islom Karimov ko`chasi 54-uy."],
["G‘ijduvon Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","200500, Buxoro viloyati,  G‘ijduvon tumani,  Dilkusho MFY, Yusuf Hamadoniy ko‘chasi,  22/1 uy."],
["Yangiyer Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","121000, Siradryo viloyati, Yangiyer shahri, T/Malik MFY, Paxtakor ko'chasi 1-uy."],
["Xo'jayli Abu Ali ibn Sino nomidagi Jamoat salomatligi texnikumi","231300, Qoraqalpog'iston Respublikasi, Xo'jayli tumani JanQo'ng'irot MFY, Taxiatosh ko’chasi raqamsiz uy."],
["Xiva Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","220900, Xorazm viloyati, Xiva shahar, Yangi xayot MFY, Feruz  ko'chasi 104-uy."],
["2-son Respublika Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","100128, Toshkent shahar, Shayxontohur tumani, Turkqo‘rg‘on ko‘chasi 9 uy."],
["Urganch Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","220900, Xorazm viloyati, Urganch shahar, Kamolot mahallasi Al Xorazmiy ko'chasi  2 A uy."],
["Paxtachi Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Samarqand viloyati, Paxtachi tumani, Amur Temur MFY Hamid Olimjon ko'chasi 7 uy."],
["Quva Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumlari","Farg'ona viloyati, Quva tumani, Taxtako'prik MFY A.Yassaviy ko'chasi 14-uy."],
["Yunusobod Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","Toshkent  shahar, Yunusobod tumani , 19 mavze 37 uy"],
["Paxtaobod Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumlari","Andijon viloyati, Paxtaobod tumani, Mash'al MFY, Yosh tadbirkorlar ko'chasi 100-uy"],
["2-son Nukus Abu Ali ibn Sino nomidagi jamoat salomatligi texnikumi","230108, Qoraqalpog‘iston Respublikasi, Nukus shahri, Chimboy guzari r/u"]
]$colleges$::jsonb) x on conflict do nothing;
insert into cc.migrations(version,checksum) values ('032','5bb2b96427ccdf82f97b707372d1bf4ab6f93b269d0ee4aded016667f630f273');
commit;

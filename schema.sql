-- Empty databases only. Stop before DDL if a baseline already exists.
begin;
do $$ begin
 if to_regclass('public.categories') is not null then raise exception 'Baseline already exists';end if;
end $$;
-- Схема для приложения поиска курсов. Вставьте в Supabase: SQL Editor -> New query -> Run.

-- Категории курсов (дерево: Языки -> Английский -> IELTS)
create table if not exists categories (
  id bigint generated always as identity primary key,
  parent_id bigint references categories(id) on delete set null,
  name text not null,
  slug text not null unique
);

-- Районы городов
create table if not exists districts (
  id bigint generated always as identity primary key,
  city text not null default 'Ташкент',
  name text not null,
  unique (city, name)
);

-- Центры (организации)
create table if not exists centers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  website text,
  phone text,
  instagram text,
  telegram text,
  created_at timestamptz not null default now()
);

-- Филиалы: у каждого свой адрес, район, координаты и рейтинг
create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references centers(id) on delete cascade,
  city text not null default 'Ташкент',
  district_id bigint references districts(id),
  address text,
  lat double precision,
  lon double precision,
  phone text,
  rating numeric(2,1),
  rating_count integer,
  rating_source text,          -- например: 2ГИС, Яндекс Карты, Google
  rating_checked_at date,
  source_url text
);

-- Курсы: цена диапазоном, с источником и статусом проверки
create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references centers(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  category_id bigint references categories(id),
  title text not null,
  price_min integer,
  price_max integer,
  price_currency text not null default 'UZS',
  price_checked_at date,
  price_source text,
  price_status text not null default 'auto_found'
    check (price_status in ('confirmed', 'auto_found', 'center_claimed')),
  duration_text text,
  format text check (format in ('offline', 'online', 'hybrid')),
  age_group text check (age_group in ('children', 'teens', 'adults', 'all')),
  extra jsonb not null default '{}'::jsonb   -- особые поля (категория прав, балл IELTS и т.д.)
);

-- Отзывы (понадобятся позже)
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references centers(id) on delete cascade,
  rating smallint check (rating between 1 and 5),
  body text,
  source text,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- Поиски пользователей: видно, что ищут, но не находят
create table if not exists search_log (
  id bigint generated always as identity primary key,
  query text not null,
  results_count integer,
  created_at timestamptz not null default now()
);

-- Индексы для фильтров
create index if not exists idx_branches_district on branches(district_id);
create index if not exists idx_branches_center on branches(center_id);
create index if not exists idx_courses_category on courses(category_id);
create index if not exists idx_courses_center on courses(center_id);
create index if not exists idx_courses_price on courses(price_min, price_max);

-- Защита: включаем Row Level Security на всех таблицах
alter table categories enable row level security;
alter table districts enable row level security;
alter table centers enable row level security;
alter table branches enable row level security;
alter table courses enable row level security;
alter table reviews enable row level security;
alter table search_log enable row level security;

-- Читать публичные данные могут все, записывать с сайта нельзя
create policy "read categories" on categories for select using (false);
create policy "read districts" on districts for select using (false);
create policy "read centers" on centers for select using (false);
create policy "read branches" on branches for select using (false);
create policy "read courses" on courses for select using (false);
create policy "read reviews" on reviews for select using (false);

-- В журнал поисков с сайта можно только добавлять
create policy "insert search_log" on search_log for insert with check (length(trim(query)) between 1 and 120 and results_count>=0 and query !~ '@|([0-9][ ().-]*){7}');

-- Районы Ташкента (проверьте написание названий)
insert into districts (city, name) values
  ('Ташкент', 'Алмазар'),
  ('Ташкент', 'Бектемир'),
  ('Ташкент', 'Мирабад'),
  ('Ташкент', 'Мирзо-Улугбек'),
  ('Ташкент', 'Сергели'),
  ('Ташкент', 'Учтепа'),
  ('Ташкент', 'Чиланзар'),
  ('Ташкент', 'Шайхантахур'),
  ('Ташкент', 'Юнусабад'),
  ('Ташкент', 'Яккасарай'),
  ('Ташкент', 'Яшнабад'),
  ('Ташкент', 'Янгихаёт')
on conflict do nothing;

do $$ declare client text;
begin
 foreach client in array array['anon','authenticated'] loop
   if to_regrole(client) is not null then
    execute format('revoke all on categories,districts,centers,branches,courses,reviews,search_log from public,%I',client);
   end if;
 end loop;
end $$;
commit;

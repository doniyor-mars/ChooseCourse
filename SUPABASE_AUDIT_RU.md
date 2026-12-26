# ChooseCourse · аудит Supabase

> Исторический снимок до исправлений. Актуальный порядок и проверка контрольных сумм приведены в DATABASE_SETUP.md. Старые хеши и описание политик к новой цепочке не относятся.

22 декабря 2026, около 16:03 по Ташкенту. PostgreSQL 17.12. Адрес проекта MCP совпал с локальным. Параметр transaction_read_only = on. Выполнялись только SELECT по метаданным и агрегированные проверки каталога. Строки пользователей, содержимое поисковых запросов и файлы не выгружались. Проверки сделаны отдельными запросами, без общей транзакции.

## Вывод

База соответствует исходному schema.sql. Из десяти файлов migrations нет ни одного с полным результатом. У 001 совпадает один из трёх индексов, остальные девять файлов не оставили ожидаемых объектов. В базе нет схемы supabase_migrations и таблицы schema_migrations. Статусы описывают наблюдаемое состояние. Установить факт запуска, отката или ручного удаления объектов по нему нельзя. По DATABASE_SETUP.md файлы предназначены для SQL Editor, пропуски номеров предусмотрены.

## Таблицы public и столбцы

7 таблиц, 54 столбца, представлений и материализованных представлений в public нет. В обозначениях ниже ! означает NOT NULL, знак равенства указывает DEFAULT. int8, int4, int2 означают bigint, integer и smallint, float8 означает double precision. Все id являются первичными ключами. У categories, districts и search_log они GENERATED ALWAYS AS IDENTITY. Последовательности categories_id_seq, districts_id_seq и search_log_id_seq существуют.

- **branches** — `id:uuid!=gen_random_uuid(), center_id:uuid!, city:text!='Ташкент'::text, district_id:int8, address:text, lat:float8, lon:float8, phone:text, rating:numeric(2,1), rating_count:int4, rating_source:text, rating_checked_at:date, source_url:text`
- **categories** — `id:int8!, parent_id:int8, name:text!, slug:text!`
- **centers** — `id:uuid!=gen_random_uuid(), name:text!, description:text, website:text, phone:text, instagram:text, telegram:text, created_at:timestamptz!=now()`
- **courses** — `id:uuid!=gen_random_uuid(), center_id:uuid!, branch_id:uuid, category_id:int8, title:text!, price_min:int4, price_max:int4, price_currency:text!='UZS'::text, price_checked_at:date, price_source:text, price_status:text!='auto_found'::text, duration_text:text, format:text, age_group:text, extra:jsonb!='{}'::jsonb`
- **districts** — `id:int8!, city:text!='Ташкент'::text, name:text!`
- **reviews** — `id:uuid!=gen_random_uuid(), center_id:uuid!, rating:int2, body:text, source:text, verified:bool!=false, created_at:timestamptz!=now()`
- **search_log** — `id:int8!, query:text!, results_count:int4, created_at:timestamptz!=now()`

Совпадают имена, типы, обязательность, значения по умолчанию и identity исходного DDL. Проверены все 12 пар город–район из schema.sql, отсутствующих и дополнительных строк нет. В reviews на момент проверки 0 строк.

## Ограничения и связи

7 PK, 2 UNIQUE, 7 FK и 4 CHECK. Нет ограничений с convalidated=false. Для внешних ключей без ON DELETE действует NO ACTION.

- **categories** — `PRIMARY KEY (id) | UNIQUE (slug) | FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL`
- **districts** — `UNIQUE (city, name) | PRIMARY KEY (id)`
- **centers** — `PRIMARY KEY (id)`
- **branches** — `FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE | FOREIGN KEY (district_id) REFERENCES districts(id) | PRIMARY KEY (id)`
- **courses** — `FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE | CHECK ((age_group = ANY (ARRAY['children'::text, 'teens'::text, 'adults'::text, 'all'::text]))) | FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL | FOREIGN KEY (category_id) REFERENCES categories(id) | CHECK ((format = ANY (ARRAY['offline'::text, 'online'::text, 'hybrid'::text]))) | PRIMARY KEY (id) | CHECK ((price_status = ANY (ARRAY['confirmed'::text, 'auto_found'::text, 'center_claimed'::text])))`
- **reviews** — `FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE CASCADE | PRIMARY KEY (id) | CHECK (((rating >= 1) AND (rating <= 5)))`
- **search_log** — `PRIMARY KEY (id)`

Удаление центра каскадно удаляет филиалы, курсы и старые отзывы. Удаление филиала обнуляет ссылку курса. FK сами по себе не гарантируют совпадения центра курса и филиала или города филиала и района.

## Индексы

Все 14 индексов готовы и валидны. Первые девять уникальных индексов обеспечивают PK и UNIQUE. Остальные пять относятся к каталогу.

- `categories_pkey` — categories USING btree (id)
- `categories_slug_key` — categories USING btree (slug)
- `districts_pkey` — districts USING btree (id)
- `districts_city_name_key` — districts USING btree (city, name)
- `centers_pkey` — centers USING btree (id)
- `branches_pkey` — branches USING btree (id)
- `courses_pkey` — courses USING btree (id)
- `reviews_pkey` — reviews USING btree (id)
- `search_log_pkey` — search_log USING btree (id)
- `idx_branches_district` — branches USING btree (district_id)
- `idx_branches_center` — branches USING btree (center_id)
- `idx_courses_category` — courses USING btree (category_id)
- `idx_courses_center` — courses USING btree (center_id)
- `idx_courses_price` — courses USING btree (price_min, price_max)

Нет индексов с первым ключом categories.parent_id, courses.branch_id и reviews.center_id. Первые два добавляет 001. Индекс старых отзывов не входит в пакет. Оценить его при росте reviews по планам запросов и стоимости каскадного удаления.

## RLS и фактические права

RLS включён на всех семи таблицах, FORCE RLS выключен. Все семь политик разрешающие (PERMISSIVE), адресованы PUBLIC.

- categories — `read categories`, SELECT USING (true)
- districts — `read districts`, SELECT USING (true)
- centers — `read centers`, SELECT USING (true)
- branches — `read branches`, SELECT USING (true)
- courses — `read courses`, SELECT USING (true)
- reviews — `read reviews`, SELECT USING (true)
- search_log — `insert search_log`, INSERT WITH CHECK (true)

Для обычных клиентов доступны все строки шести читаемых таблиц, включая все столбцы. На них нет политик записи. У search_log нет клиентской политики чтения, изменения и удаления. INSERT не ограничивает содержимое сверх типов и обязательности. Контакты и служебные поля каталога следует отдельно утвердить для публикации.

У anon и authenticated на всех семи таблицах подтверждены SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER и MAINTAIN. Привилегии таблицы и разрешение RLS проверяются раздельно. [PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) исключает TRUNCATE и REFERENCES из RLS. Это избыточные права SQL. Наличие доступного извне HTTP-метода для этих операций не установлено. В public также обнаружены широкие права по умолчанию для новых таблиц и EXECUTE для функций. Они зависят от роли создателя. Перед выпуском сверить ACL именно для роли развёртывания.

## Функции, триггеры и Storage

В public нет функций и процедур. Схема cc отсутствует. На public и auth.users нет пользовательских триггеров. auth.users и auth.uid() существуют. Внутренние триггеры FK в этот подсчёт не входят. У storage обнаружены 11 служебных триггеров на buckets и objects, включая защиту удаления, проверку имени, версионирование и обновление времени. Служебные схемы Supabase проверены в части зависимостей проекта.

В storage.buckets 0 записей, RLS не фильтровал результат проверки. На storage.buckets и storage.objects RLS включён без FORCE, политик нет. В 013 ожидаются закрытый avatars (2 МиБ) и публичный center-media (5 МиБ), оба допускают JPEG, PNG и WebP. Политика my_avatar ограничивает путь папкой пользователя и расширениями jpg/png/webp. В 018 center_files разрешает запись только с окончанием .webp для администратора или соответствующего владельца. Согласовать форматы с клиентом. Публичная раздача center-media требует проверки допустимости изображений до загрузки.

## Сверка каждого файла

| Файл | Результат | Проверяемые признаки |
|---|---|---|
| schema.sql | Совпадает | 7 таблиц, ограничения, индексы, политики и районы. Повторный запуск столкнётся с существующими CREATE POLICY |
| 001_catalog_indexes.sql | Частичное совпадение 1/3 | idx_courses_center уже задан в schema.sql и совпадает. Нет idx_courses_branch и idx_categories_parent. Это не свидетельство частичного выполнения транзакции |
| 012_auth.sql | Отсутствует | Нет cc, profiles, has_role, new_profile, cc_user и assign_role |
| 013_profile.sql | Отсутствует | Нет user_library, обоих бакетов и my_avatar |
| 016_reviews.sql | Отсутствует | Нет center_members, feedback, votes, reports, owns, pending_review, count_votes, review_action. reviews остаётся отдельной таблицей |
| 017_admin.sql | Отсутствует | Нет notifications, audit_log, settings, course_views, cc.audit, триггеров аудита, search_admin и search_date |
| 018_catalog.sql | Отсутствует | Нет publication, translations, provenance на пяти таблицах, verification, дополнительных полей и проверок, guard, safe_delete, price_alert и center_files. Исходные политики на месте |
| 019_owner.sql | Отсутствует | Нет claims, one_request, decide_claim |
| 020_applications.sql | Отсутствует | Нет applications, application_events, validate_application, notify_application и индексов заявок |
| 021_import.sql | Отсутствует | Нет imports, admin_import, review_import |
| 025_release.sql | Отсутствует | Нет refresh_queue, refresh_once, queue_price_checks, finish_check, feedback_public, membership_users, submissions_timeline. Вместо log_search действует исходная политика |

## Конфликты и условия выпуска

1. **Сначала ограничить права.** В 017 выдача INSERT(query,results_count) не снимает имеющийся INSERT на всю search_log. В 025 фильтр запроса не запрещает задавать created_at при сохранении общего INSERT. Для клиентских ролей оставить только нужные столбцы записи, чтение администратором через RLS и необходимые права последовательностей. Проверить аналогичные широкие разрешения каталога и user_library. Отдельно ограничить частоту записи. Регулярное выражение 025 не гарантирует удаления всех персональных данных.
2. **Публикация.** 018 помечает существующие записи published, новые по умолчанию draft. Центры получают pending, а публичное условие исключает только suspended среди статусов проверки. Уточнить допустимость pending и rejected. Проверить доступность provenance, email и источников. owner_edit и owner_add допускают изменение publication в рамках владения, guard не требует одобрения публикации администратором. Если требуется премодерация, ограничить переходы до релиза.
3. **Согласованность.** По агрегатам 0 нарушений coordinates, 0 нарушений price_bounds, 0 несовпадений центров и городов, 0 категорий в циклах. Проверки повторяют семантику SQL, включая NULL. В 018 оба CHECK добавляются NOT VALID. После повторной проверки отдельно валидировать их. Триггер guard не проверяет старые строки задним числом.
4. **Заявки.** Функция cc.validate_form из 020 с SECURITY DEFINER проверяет курс, центр и филиал, но не повторяет все условия видимости категории и района из 018. Согласовать правила и проверить скрытые категории и районы на тестовой базе.
5. **Зависимости.** Имена пяти политик read … для 018, insert search_log для 025 и двух последовательностей для 018 сейчас совпадают. Скрипты используют неквалифицированные имена. Перед запуском проверить search_path, права владельца на auth.users, storage и public. В 013 есть прямой INSERT в storage.buckets. Проверить его совместимость на staging со служебными триггерами. Если бакеты создаются через Storage API, подготовить согласованную версию 013 без повторного INSERT.
6. **Роли и эксплуатация.** В 012 первый администратор требует отдельного доверенного назначения, поскольку assign_role требует действующего администратора. Проверить регистрацию после установки cc_user. В 025 queue_price_checks закрыта для клиентских ролей. Расписание файл не создаёт. Проверить запуск владельцем только на staging.

## План безопасного применения

1. Зафиксировать версию файлов и контрольные суммы. Сделать резервную копию, проверить восстановление в изолированном проекте. Использовать обезличенные тестовые данные и отключить внешние уведомления. На пустом стенде один раз создать schema.sql. На текущей базе пропустить schema.sql, seed_test.sql и cleanup_test.sql.
2. На стенде повторить проверку объектов, политик и агрегатов. Подготовить изменения прав и согласовать публикацию. Пройти все десять файлов в указанном порядке. У каждого собственные BEGIN и COMMIT. После первой ошибки остановиться, сверить фактическое состояние и устранить причину. Не повторять успешно завершённые файлы.
3. **001 → 012 → 013.** У 001 есть IF NOT EXISTS, определение существующего индекса проверено. Проверить оба новых индекса. Проверить создание профиля для новых и существующих пользователей без вывода идентификаторов, назначение администратора, изоляцию библиотек, загрузку и чтение файлов.
4. **016 → 017 → 018.** Проверить модерацию, голоса, аудит и настройки. Затем проверить замену пяти политик, публикацию, права владельцев, допустимость удаления и уведомления. Валидировать coordinates и price_bounds отдельным согласованным шагом.
5. **019 → 020 → 021 → 025.** Проверить решения по владению, видимость заявок, события, модерацию импорта, ограничения журнала и закрытие задач. Прогнать положительные и отрицательные сценарии для гостя, двух студентов, владельцев разных центров, модератора и администратора. Проверить EXECUTE для всех RPC и доступ к закрытым файлам.
6. После успешной репетиции повторить сверку в рабочем проекте, сделать свежую копию и запланировать окно с ограничением записи. Обычный CREATE INDEX и ALTER TABLE могут блокировать операции. Задать предел ожидания блокировок, согласовать выпуск приложения, повторить проверенную последовательность и фиксировать результат каждого файла во внешнем журнале. Проверить итоговые 22 таблицы public, RLS, права, два бакета, функции, триггеры и индексы по определениям.
7. При сбое откатить открытую транзакцию и остановить выпуск. Ранее закоммиченные файлы сохранятся. Для них заранее подготовить проверенное обратное изменение или восстановление из копии с учётом новых записей и отдельных файлов Storage. До завершения проверки не включать зависящие от миграций функции приложения.

Изменений в БД и Storage не выполнялось. Применимость скриптов оценена статически. Запуск миграций, фактические операции под клиентскими ролями и восстановление копии в рамках этого аудита не выполнялись.


## Дополнение к пункту 9. Конфликты между миграциями и приложением

Статическая сверка. Новые таблицы и функции ещё не установлены. Сценарии ниже предназначены для изолированного стенда.

| Приоритет | Где | Что проверить и исправить |
|---|---|---|
| Высокий | 016, 018, 019 и Owner.jsx | decide_claim при одобрении меняет роль только student. Для moderator создаётся членство, но cc.owns и кабинет требуют owner. Ограничить допустимые роли заявителей или поддержать несколько ролей без потери прав модератора. Проверить одобрение заявки от модератора. |
| Высокий | 018 и 019 | У центра может быть несколько владельцев. Приостановка одной заявки переводит весь центр в suspended и отключает права остальных через cc.owns. Разделить отзыв членства и блокировку центра, если это разные действия. Проверить сценарий с двумя владельцами. |
| Высокий | 016 и 018 | view_feedback разрешает публично читать опубликованные отзывы без проверки видимости центра. SELECT на всю feedback включает user_id. Проверить, должны ли отзывы скрываться вместе с центром и нужен ли публичный идентификатор автора. Для публичного вывода ограничить состав полей. |
| Высокий | 020 и Applications.jsx | Интерфейс скрывает отмену заявок enrolled и rejected. Политика manage_application проверяет новый статус cancelled для студента, но не запрещает переход из этих состояний. Зафиксировать допустимые переходы на уровне БД и проверить историю событий. |
| Средний | 018 и Editor.jsx | При любом редактировании владельцем курса с итоговым price_status=confirmed триггер guard_catalog меняет его на center_claimed, даже если изменено только описание. Проверить, требуется ли сброс только при изменении цены. |
| Средний | 018, 019, 020 | safe_delete проверяет лишь часть ссылок. Связанные claims, center_members и applications могут остановить удаление черновика по внешнему ключу. Показывать причину в интерфейсе и предлагать архивирование. Не включать каскадное удаление автоматически. |
| Средний | 021 и schema.sql | Повторный slug категории или пара город–район конфликтуют с UNIQUE. Ошибка одной строки откатывает одобрение всего пакета. Проверять дубли внутри пакета и в каталоге до одобрения. |

### Уточнения после проверки кода

- media.js преобразует изображения в WebP до отправки, поэтому ограничение center_files совместимо со штатным загрузчиком.
- import.js заполняет price_currency и price_status, проверяет наличие города для филиалов и районов. При другом источнике пакета пропущенные поля могут передаваться как NULL вместо DEFAULT.
- Триггер protect_bucket_control_insert проверяет настройки жизненного цикла, которые 013 явно не задаёт. Сам факт наличия триггера не доказывает блокировку миграции.
- Имена и параметры вызовов assign_role, review_action, decide_claim и review_import в проверенных компонентах совпадают с SQL.

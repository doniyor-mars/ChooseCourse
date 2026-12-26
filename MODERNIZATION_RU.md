# ChooseCourse — модернизация (декабрь 2026)

## Исправленные баги

1. **Авторизация: `localhost` в письмах.** `src/pages/Auth.jsx` формировал `emailRedirectTo` из `window.location.origin`. Создана среда-зависимая конфигурация `src/lib/appUrl.js`: dev → актуальный LAN IP (`192.168.1.13:5173`), production → только публичный HTTPS-домен (`VITE_SITE_URL`), приватные IP в production игнорируются. `vite.config.js` слушает `0.0.0.0`, разрешает LAN-хост. Добавлена проверка `node scripts/check-auth-config.mjs`.
2. **PKCE: залипший повтор ссылки.** Кэш обмена кодом в `Auth.jsx` удерживал отклонённый промис 60 секунд; теперь при ошибке кэш сбрасывается. При открытии ссылки на другом устройстве показывается понятная причина и рабочая форма «Отправить новую ссылку» (signInWithOtp в текущем браузере).
3. **Vite / локальный API origin.** `server/local.js` теперь разрешает origin `SITE_URL` при проксировании и логирует ошибки вместо пустого `catch`.
4. **AI Assistant: зависание состояния загрузки.** `ask()` обёрнут в `try/finally`; навигация по карте переведена с `location.assign` на `useNavigate` (без перезагрузки страницы).
5. **Визуальные дефекты тёмной темы и входа.** Переопределены устаревшие градиенты `.intro` и пустая левая половина `.auth.panel:has(h1)` (маска с нулевой прозрачностью скрывала иллюстрацию), исправлена компоновка 6-элементной нижней мобильной навигации.
6. **Устаревшие цвета в JSX.** Приведены к единой палитре `Artwork.jsx`, `CityPrint.jsx`, `BranchMap.jsx`, `CenterMap.jsx`, `Center.jsx`, `City.jsx`, `Home.jsx`, `flight.svg`.
7. **Производительность.** Удалён встроенный base64-шрифт Instrument Sans (~40 КБ CSS); motion-функции загружаются лениво; основной JS-бандл уменьшен с 292 КБ до 273 КБ, CSS с 137 КБ до 125 КБ.

## Новая дизайн-система

«Атлас выбора»: Signal Vermilion `#C43B2B`, Prussian Ink `#1D3557`, Marigold `#D18C17`, Atlas Blue `#2F5EA8` на минеральном фоне `#F3F5F9`; Manrope (self-hosted, кириллица + латиница). Все legacy CSS переведены на семантические токены (`scripts/tokenize-css.mjs`), единый источник — `src/identity.css`. Подробности — `DESIGN.md`.

## Использованные Skills и библиотеки

- Skills: `animate`, `frontend-design`, `impeccable`, `gsap-core`, `design-taste-frontend`.
- Библиотеки (уже установлены, новые не добавлялись): `motion/react` (LazyMotion + AnimatePresence, route/modal/chat переходы), `gsap` (счётчики и стаггеры), `Manrope`, `lucide-react`, `@tanstack/react-query`.

## Проверки

- `npm run lint` — 0 ошибок.
- `npm test` — 48/48 unit tests (добавлены `tests/appUrl.test.js`).
- `npx playwright test` — 39/39 e2e (добавлен `e2e/responsive.spec.mjs`: 8 ширин × 8 маршрутов).
- `npm run build` — успешна.
- Секреты в `dist`: GEMINI_API_KEY и AI_GUARD_TOKEN отсутствуют; в бандле только публичные `VITE_*` ключи Supabase anon и Geoapify.
- Живая проверка dev-сервера: при открытии `http://localhost:5173` запросы signup/recover/Google OAuth уходят с `redirect_to=http://192.168.1.13:5173/...`.

## Что требует участия владельца

1. **Supabase Dashboard → Authentication → URL Configuration** — выставить Site URL и Redirect URLs по инструкции `AUTH_SETUP_RU.md`. Без этого Supabase продолжит вкладывать старый `localhost` в письма, даже при исправленном клиенте.
2. **Gmail / телефон** — реальная доставка письма и открытие на втором устройстве не проверялись: нет доступа к почтовому ящику и DHCP/маршрутизатору. Проверьте вручную после шага 1.
3. **Google OAuth** — сейчас отключён в Supabase (`external.google: false`); включение требует доступа к Dashboard и Google Cloud Console.
4. **Production домен** — задать `VITE_SITE_URL=https://<домен>` и прописать его в Supabase перед публикацией. Deployment и изменение Production Supabase не выполнялись.

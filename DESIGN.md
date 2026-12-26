# ChooseCourse — DESIGN.md

## Направление: «Атлас выбора»

Premium EdTech / Modern SaaS. Визуальная метафора — картографический атлас и редакционная точность: спокойная минеральная поверхность, глубокий прусский чернильный цвет для структуры, сигнальный киноварный для действий и марigold для оценок и акцентов. Отказ от прежней бирюзовой и indigo-палитры, а также от шаблонных фиолетовых/неоновых градиентов.

## Цветовая система

| Роль | Light | Dark | Применение |
| --- | --- | --- | --- |
| Canvas | `#F3F5F9` | `#0D1423` | фон страницы |
| Surface | `#FFFFFF` | `#162034` | карточки, панели, формы |
| Surface subtle | `#E9EDF5` | `#1E2A42` | вложенные блоки, чипы |
| Ink | `#151E33` | `#EEF2FA` | основной текст |
| Ink strong | `#0B1324` | `#FFFFFF` | заголовки |
| Muted | `#5A6782` | `#A6B3CC` | вторичный текст (≥4.5:1) |
| Line | `#DCE3EE` | `#2B3955` | границы |
| Primary | `#C43B2B` | `#EF715B` | CTA, бренд-знак, активные состояния |
| Primary hover | `#A52D20` | `#F48A77` | hover CTA |
| Secondary | `#1D3557` | `#A8C3EC` | навигация, глубина, сквозные панели |
| Accent (Marigold) | `#D18C17` | `#F0B647` | рейтинги, бейджи, подсветка |
| Info (Atlas blue) | `#2F5EA8` | `#9CC0FA` | ссылки, AI, информационные состояния |
| Success | `#1E7757` | `#6BD3A8` | успех, сравнение |
| Danger | `#C43B2B` | `#F47161` | ошибки |

Все legacy CSS-файлы переведены на семантические токены (`scripts/tokenize-css.mjs`), единый источник — `src/identity.css`.

## Типографика

- Одна гарнитура: **Manrope** (self-hosted, variable, latin + cyrillic, `src/type/manrope/files/`). Удалён встроенный base64 Instrument Sans (≈40 КБ CSS) для снижения размера бандла.
- Display: 700–800, tracking −0.038em, `text-wrap: balance` / `pretty`.
- Body: 500, 15px, line-height 1.55, `tabular-nums` для цен и рейтингов.
- `.ts-title` сохранён как совместимый класс и отображается Manrope.

## Геометрия и глубина

- Радиусы: карточки/панели 18px, кнопки/поля 12px, чипы 999px, hero 24px.
- Одна глубина на элемент: тонкая граница в покое (`--elevation` только для приподнятых поверхностей), более выразительная тень только на hover (`--float`).
- Фокус: 2px `--primary` + offset 3px; selection и caret из палитры; кастомный скроллбар.

## Анимация

Токены: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--dur-press: 140ms`, `--dur-ui: 220ms`, `--dur-modal: 320ms`.

- Route transitions: `motion/react` `LazyMotion` (features лениво загружаются) + `AnimatePresence`, opacity + 8px translateY.
- Scroll reveal: `IntersectionObserver` (`useScrollReveal`), одноразовый `cc-rise`, контент по умолчанию видим.
- GSAP: анимированные счётчики в Dashboard (`gsap.matchMedia`), стаггер этапов анализа в `Analysis.jsx`.
- Микроинтеракции: hover карточек/кнопок с `@media (hover: hover) and (pointer: fine)`, typing dots в AI, skeleton shimmer, модальные окна и тосты.
- `prefers-reduced-motion`: только мягкие opacity-переходы, без перемещений и бесконечных циклов.

## Компоненты и адаптивность

- Desktop First; сетки на `minmax(0, 1fr)`, везде `min-width: 0` и `overflow-wrap: anywhere`.
- Мобильная навигация: 6 основных разделов в закреплённой нижней панели (равные доли 1/6, safe-area-inset), компактная верхняя панель с брендом, языком, темой и входом.
- Hero-форма на телефоне: полноширинные поля, кнопка во всю ширину; категории — сетка 4/3 колонки без горизонтального скролла.
- Проверено на 320 / 375 / 390 / 430 / 768 / 1024 / 1440 / 1920 px (`e2e/responsive.spec.mjs`).

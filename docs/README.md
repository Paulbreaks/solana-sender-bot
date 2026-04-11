# usdtx

Монорепо проекта `usdtx`:

- `apps/api`: Fastify + Prisma + worker (cron)
- `apps/web`: React + Vite + Tailwind v4 + shadcn/ui
- `packages/*`: shared/config/sdk пакеты
- `infra/docker/compose.dev.yml`: локальная docker-среда

## Быстрый старт

1. Скопируй `.env.example` в `.env` (если `.env` отсутствует).
2. Запусти `docker compose -f infra/docker/compose.dev.yml up -d --build`.
3. Проверь сервисы:
   - API: `http://localhost:${API_PORT:-38127}/health`
   - Web: `http://localhost:${WEB_PORT:-45179}`
   - phpMyAdmin: `http://localhost:${PHPMYADMIN_PORT:-48086}`

В текущем `infra/docker/compose.dev.yml` для phpMyAdmin включен автологин (без формы ввода).

## Демо доступ

- Логин: `admin@usdtx.local`
- Пароль: `demo12345`

Пользователь создается миграцией и доступен после `make migrate`.

## Логика бота

Подробное описание бизнес-логики вынесено в отдельный файл:  
[`docs/BOT_LOGIC.md`](./BOT_LOGIC.md)

## Web маршруты (текущее)

- `/` — Главная: таблица прогресса (история операций) + тумблер on/off бота.
- `/working` — Рабочие кошельки.
- `/new-wallets` — Новые кошельки.
- `/no-sol` — Кошельки без SOL.
- `/no-token` — Кошельки без токена.
- `/transfer` — Переводы/зачисления.
- `/settings` — Настройки.

Worker scheduler:

- Используется динамический scheduler внутри `apps/api/src/worker`.
- Источник настроек: таблица `settings` (`status`, `time_sec`).
- При изменении `time_sec`/`status` новые параметры применяются автоматически без перезапуска worker.

## SDK Endpoints

Техническая документация по SDK-эндпоинтам и формату ошибок:  
[`docs/SDK_ENDPOINTS.md`](./SDK_ENDPOINTS.md)

## API (текущее)

- `POST /api/auth/login`
  - body: `{ "email": "...", "password": "..." }`
  - response `200`: `{ "id": 1, "email": "..." }`
- `GET /api/wallets?filter=<value>`
  - `filter`: `all | working | new | no-sol | no-token`
  - response: `{ "items": [...] }`

Фильтры:

- `working`: `empty_sol = true` и `empty_token = true`
- `new`: `empty_sol = false` и `empty_token = false` и `updated_at = null`
- `no-sol`: `empty_sol = false` и `updated_at != null`
- `no-token`: `empty_token = false` и `updated_at != null`

## Полезные команды

- `docker compose -f infra/docker/compose.dev.yml up -d --build`
- `docker compose -f infra/docker/compose.dev.yml down`
- `docker compose -f infra/docker/compose.dev.yml logs --tail=200 api`
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:gen`
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:migrate`
- `make help` (краткие команды через `Makefile`)
- `make up`, `make down`, `make logs`, `make db-gen`, `make migrate`

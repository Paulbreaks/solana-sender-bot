# usdtx template

Шаблон монорепо для быстрого старта:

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

По умолчанию phpMyAdmin просит логин/пароль.  
Чтобы включить вход без формы (автологин), установи в `.env`:

```env
PHPMYADMIN_ALLOW_NO_PASSWORD=true
```

## Демо доступ

- Логин: `admin@usdtx.local`
- Пароль: `demo12345`

Пользователь создается миграцией и доступен после `make migrate`.

## API (текущее)

- `POST /api/auth/login`
  - body: `{ "email": "...", "password": "..." }`
  - response `200`: `{ "id": 1, "email": "..." }`
- `GET /api/wallets?filter=<value>`
  - `filter`: `all | working | new | no-sol | no-token`
  - response: `{ "items": [...] }`

Фильтры:

- `working`: `empty_sol = false` и `empty_token = false`
- `new`: `updated_at = null`
- `no-sol`: `empty_sol = true`
- `no-token`: `empty_token = true`

## Инициализация нового проекта

Когда используешь этот стек для нового проекта, выполни:

```bash
pnpm template:init <project_name>
```

Скрипт автоматически:

- переименует проект и workspace-пакеты (`usdtx` -> `<project_name>`)
- обновит `.env` и `.env.example`
- выставит случайные свободные порты для MySQL/API/Web/phpMyAdmin
- переименует `<name>.code-workspace` (если файл существует)

## Полезные команды

- `docker compose -f infra/docker/compose.dev.yml up -d --build`
- `docker compose -f infra/docker/compose.dev.yml down`
- `docker compose -f infra/docker/compose.dev.yml logs --tail=200 api`
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:gen`
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:migrate`
- `make help` (краткие команды через `Makefile`)
- `make up`, `make down`, `make logs`, `make db-gen`, `make migrate`

`pnpm template:init <project_name>` обновляет фильтры пакетов автоматически.

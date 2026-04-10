# CLI

- `pnpm template:init <project_name>` — переименовать стек и сгенерировать случайные порты.
- `docker compose -f infra/docker/compose.dev.yml up -d --build` — запустить окружение.
- `docker compose -f infra/docker/compose.dev.yml down` — остановить окружение.
- `docker compose -f infra/docker/compose.dev.yml down -v` — остановить и удалить volumes.
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:gen` — Prisma generate.
- `docker compose -f infra/docker/compose.dev.yml exec api pnpm --filter @usdtx/api db:migrate` — Prisma migrate.

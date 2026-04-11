# CLI

- `pnpm template:init <project_name>` — переименовать стек и сгенерировать случайные порты.
- `make up` — запустить окружение.
- `make down` — остановить окружение.
- `make reset` — остановить и удалить volumes.
- `make logs` — смотреть логи всех сервисов.
- `make api-logs` — смотреть логи API.
- `make web-logs` — смотреть логи Web.
- `make db-gen` — Prisma generate.
- `make migrate` — Prisma migrate dev.

## API quick check

- `curl -X POST http://localhost:38127/api/auth/login -H 'Content-Type: application/json' -d '{"email":"admin@usdtx.local","password":"demo12345"}'`
- `curl 'http://localhost:38127/api/wallets?filter=working'`

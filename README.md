# Token Activity Bot

This repository contains a self-hosted Solana bot and admin UI for creating
controlled, observable transfers of one custom SPL token between managed
wallets. It is intended for integration testing, demonstrations, and
observability/load experiments where visible on-chain token movement is useful.

Do not use it to mislead users, investors, markets, or third parties about real
demand, liquidity, or adoption.

## Components

- `apps/api` — Fastify API, Prisma schema, and worker.
- `apps/web` — React admin UI.
- `packages/sol-sdk` — wallet, balance, SOL, and SPL-token utilities.
- `infra/docker` — Docker Compose definitions and MySQL bootstrap SQL.

## Local setup

1. Copy `.env.example` to `.env` and replace every secret placeholder.
2. Start the stack: `make up`.
3. Apply migrations: `make migrate`.
4. Create the first administrator:

   ```bash
   docker compose -f infra/docker/compose.dev.yml exec api \
     pnpm --filter @usdtx/api admin:bootstrap
   ```

The worker starts disabled. Verify the configured RPC cluster, token mint,
wallet balances, and access controls before enabling it.

## Interface language

The UI opens in English by default. Use the `EN` / `RU` selector on the sign-in
screen or in the application header to switch language; the choice is stored in
the browser.

## Documentation

- [Bot behavior](./docs/BOT_LOGIC.md)
- [Usage guide](./docs/USAGE.md)
- [Worker scheduling](./docs/CRON.md)
- [API and transfer responses](./docs/SDK_ENDPOINTS.md)
- [WebSocket endpoints](./docs/WS.md)
- [Security and incident response](./docs/SECURITY.md)
- [Operations](./docs/FOR_PROD.md)
- [Commands](./docs/CLI.md)

## Author

Created by [@jetnc](https://t.me/jetnc).

# Operations

## Required environment

Set unique production values for:

- `FERNET_KEY`
- `AUTH_JWT_SECRET`
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- database credentials
- `CORS_ORIGIN`
- `SOLANA_RPC_URL`

Set `AUTH_COOKIE_SECURE=true` and terminate TLS before exposing the UI. Use a
private authenticated RPC endpoint for real-fund deployments.

## Deployment

Start the production Compose stack:

```bash
docker compose -f infra/docker/compose.prod.yml up -d --build
```

The API applies Prisma migrations before accepting traffic. Then create or rotate
the administrator:

```bash
docker compose -f infra/docker/compose.prod.yml exec api \
  pnpm --filter @usdtx/api admin:bootstrap
```

Verify service health, authenticate, configure the token, and review balances
before enabling the worker.

## Updates

```bash
git pull
docker compose -f infra/docker/compose.prod.yml up -d --build api worker web
```

Do not publish MySQL or the API directly unless network access is intentionally
restricted. See [SECURITY.md](./SECURITY.md) for incident response and key
rotation.

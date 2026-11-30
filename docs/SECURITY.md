# Security

## Controls

- API and WebSocket routes require a JWT stored in an `httpOnly` cookie.
- State-changing API requests require `ADMIN`.
- Passwords are stored as bcrypt hashes.
- Private keys are encrypted at rest and are never included in wallet-list API
  responses.
- `FERNET_KEY`, `AUTH_JWT_SECRET`, `CORS_ORIGIN`, and `SOLANA_RPC_URL` are
  required at startup.
- The worker is disabled after the security migration and must be explicitly
  enabled after review.

## Administrator bootstrap

Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 16 characters, then
run:

```bash
pnpm --filter @usdtx/api admin:bootstrap
```

The baseline migration contains no default users or wallet records.

## Dependency note

`pnpm audit --prod` currently reports one high-severity advisory in
`bigint-buffer`, a transitive dependency of the legacy Solana SDK with no
upstream patched release. The application does not call the vulnerable helper
directly. Track the advisory and replace the legacy SDK dependency when a
compatible remediation is available.

## Incident response

Treat exposed private keys, encryption keys, passwords, and RPC credentials as
compromised. Stop the worker, move assets to freshly generated wallets, rotate
all affected secrets, deploy the new configuration, and recreate the
administrator. Remove leaked data from Git history using an approved coordinated
rewrite process.

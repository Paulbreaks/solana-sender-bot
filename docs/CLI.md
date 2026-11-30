# Commands

| Command | Purpose |
| --- | --- |
| `pnpm template:init <name>` | Rename the template and allocate ports. |
| `make up` / `make down` | Start or stop the development stack. |
| `make reset` | Remove development containers and volumes. |
| `make logs` | Tail all service logs. |
| `make db-gen` / `make migrate` | Generate Prisma Client or apply development migrations. |
| `pnpm --filter @usdtx/api test` | Run API unit tests. |
| `pnpm --filter @usdtx/api admin:bootstrap` | Create or rotate the administrator from environment variables. |

## Authenticated API check

Use an origin-neutral base URL from your environment:

```bash
API_URL="$VITE_API_BASE_URL"
curl -i -c cookies.txt -X POST "$API_URL/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"<ADMIN_EMAIL>","password":"<ADMIN_PASSWORD>"}'
curl -b cookies.txt "$API_URL/api/auth/me"
```

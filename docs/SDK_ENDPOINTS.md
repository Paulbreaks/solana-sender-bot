# API Transfer Responses

Transfer endpoints return a stable response shape:

```json
{
  "success": false,
  "message": "Insufficient token balance",
  "signature": null,
  "errorCode": "INSUFFICIENT_TOKEN_BALANCE"
}
```

| Code | Meaning |
| --- | --- |
| `INSUFFICIENT_SOL_BALANCE` | Sender cannot cover fees, rent, or SOL transfer amount. |
| `INSUFFICIENT_TOKEN_BALANCE` | Sender lacks the configured SPL token. |
| `RPC_ERROR` | Any unmapped RPC or network failure. |

`INSUFFICIENT_SOL_BALANCE` can occur during a token transfer if creating the
receiver's associated token account requires rent.

## Relevant endpoints

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/login` | Start an authenticated browser session. |
| `POST /api/settings/tests/transfer` | Transfer SOL or the configured token from the admin wallet. |
| `POST /api/wallets/withdraw-to-admin` | Withdraw SOL or token from a managed wallet. |
| `GET /api/wallets/:id/balance` | Read SOL and configured token balances. |
| `GET /api/settings/admin-wallet/:id/balance` | Read the admin wallet balance. |

All endpoints except health and login require an authenticated session. State
changes require the `ADMIN` role.

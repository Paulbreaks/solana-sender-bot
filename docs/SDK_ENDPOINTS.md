# SDK Endpoints and Errors

This document describes SDK-related API endpoints and normalized error format.

## Error format for SDK transfer endpoints

For transfer operations, API returns a unified response:

```json
{
  "success": false,
  "message": "Insufficient token balance",
  "signature": null,
  "errorCode": "INSUFFICIENT_TOKEN_BALANCE"
}
```

`errorCode` values:

- `INSUFFICIENT_SOL_BALANCE`: sender does not have enough SOL (lamports) for transaction/fee.
- `INSUFFICIENT_TOKEN_BALANCE`: sender does not have enough custom token balance.
- `RPC_ERROR`: any other Solana/RPC error not mapped to known balance cases.

Note: `INSUFFICIENT_SOL_BALANCE` can also happen during token transfer when receiver token account (ATA) must be created and sender has not enough SOL for rent + fee.

`message` values for mapped balance cases:

- `Insufficient SOL balance`
- `Insufficient token balance`

These values are produced by `@usdtx/sol-sdk` (`SdkTransferError`) and can be used directly in bot logic.

## Error mapping scenarios (reference)

This section is intentionally detailed to reuse the same rules in other projects.

### `INSUFFICIENT_SOL_BALANCE`

Mapped when SDK detects one of typical SOL/rent shortage patterns:

- `insufficient lamports`
- `transfer: insufficient lamports`
- `insufficient funds for rent`
- `attempt to debit an account but found no record of a prior credit`
- `insufficient funds` (context-dependent SOL failure)

Important:

- This code can happen during token transfer too (not only SOL transfer), for example when ATA creation requires rent.

### `INSUFFICIENT_TOKEN_BALANCE`

Mapped when SDK detects token-program insufficient funds patterns, for example:

- `Instruction: TransferChecked` + `insufficient funds`
- token program (`Tokenkeg...`) insufficient funds logs

### `RPC_ERROR`

Fallback for all other cases that are not recognized by the mapping rules.

Usage recommendation for bots:

1. Treat `INSUFFICIENT_SOL_BALANCE` as sender SOL depletion case.
2. Treat `INSUFFICIENT_TOKEN_BALANCE` as sender token depletion case (optionally retry with min amount).
3. Treat `RPC_ERROR` as unknown/transient and keep wallet flags unchanged unless you have extra heuristics.

## API endpoints used in SDK flows

### GET `/api/settings/admin-wallet/:id/balance`

Returns admin wallet balances.

Response example:

```json
{
  "walletId": 1,
  "pubkey": "AdminPubkey...",
  "sol": 0.1234,
  "tokens": [
    { "pubkey": "MintPubkey...", "symbol": "USDT", "decimal": 6, "amount": "10.5" }
  ]
}
```

### POST `/api/settings/tests/transfer`

Transfers SOL or configured token from admin wallet to selected wallet.

Request body:

```json
{
  "walletPubkey": "TargetWalletPubkey...",
  "asset": "sol",
  "amount": 0.001
}
```

`asset`:

- `sol`
- `token`

Success response example:

```json
{
  "success": true,
  "message": "SOL transfer success (0.001 SOL)",
  "signature": "5x...abc",
  "errorCode": null
}
```

Error response example (mapped):

```json
{
  "success": false,
  "message": "Insufficient SOL balance",
  "signature": null,
  "errorCode": "INSUFFICIENT_SOL_BALANCE"
}
```

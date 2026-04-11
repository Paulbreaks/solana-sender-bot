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

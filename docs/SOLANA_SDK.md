# Solana SDK Notes

`@usdtx/sol-sdk` supports standard SPL Token Program transfers, not Token-2022.
It provides wallet generation, balance reads, SOL transfers, SPL transfers, and
maximum-SOL withdrawal estimation.

Amounts sent to the chain are converted to integer base units. Token transfers
use `TransferChecked` and create a receiver ATA when absent.

Errors are normalized before business logic consumes them:

- `INSUFFICIENT_SOL_BALANCE`
- `INSUFFICIENT_TOKEN_BALANCE`
- `RPC_ERROR`

Never expose, log, or commit a private key, recovery phrase, Fernet key, or RPC
credential. Confirm the recipient, mint, amount, fee payer, and cluster before
enabling transfers with real funds.

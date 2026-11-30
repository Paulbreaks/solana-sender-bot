# Bot Behavior

## Transfer loop

When `settings.status` is `on`, the worker runs every `settings.time_sec` seconds:

1. Select two distinct wallets where `empty_sol = true` and `empty_token = true`.
2. Select an integer token amount in `[min_amount, max_amount]`.
3. Send the configured SPL token from sender to receiver.
4. Record a successful token transfer in `logs`; record failures in `errors`.

The worker disables the bot when only one eligible wallet remains. A Telegram
notification is currently a log-only stub.

## Wallet state

The historic column names are inverted: `emptySol = true` and `emptyToken = true`
mean the wallet is eligible to operate. The UI groups wallets as follows:

| Group | Query condition |
| --- | --- |
| Working | `empty_sol = true AND empty_token = true` |
| New | both flags are `false` and `updated_at IS NULL` |
| No SOL | `empty_sol = false AND updated_at IS NOT NULL` |
| No token | `empty_token = false AND updated_at IS NOT NULL` |

## Failure handling

- Insufficient SOL: write an error and mark the sender as no-SOL.
- Insufficient token: retry once using `min_amount`; after another token-balance
  failure, mark the sender as no-token.
- Any other RPC failure: write an error without changing wallet state.

The sender pays transaction fees and, when needed, rent for the receiver's
associated token account.

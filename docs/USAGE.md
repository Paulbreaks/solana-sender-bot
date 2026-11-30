# Usage Guide

Use this bot only for controlled testing, demonstrations, or observability
experiments. Do not use it to misrepresent token demand, liquidity, or market
activity.

## 1. Start safely

1. Copy `.env.example` to `.env`.
2. Set unique values for `FERNET_KEY`, `AUTH_JWT_SECRET`, database credentials,
   `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
3. Set `SOLANA_RPC_URL` to the intended cluster. Use devnet or a private test
   environment first.
4. Start the development stack and create an administrator:

   ```bash
   make up
   make migrate
   docker compose -f infra/docker/compose.dev.yml exec api \
     pnpm --filter @usdtx/api admin:bootstrap
   ```

The bot is disabled after migration. Keep it disabled until every step below is
complete.

## 2. Configure the admin wallet and token

1. Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. Open **Settings** and create the admin wallet.
3. Copy its public address and fund it with enough SOL for transaction fees and
   receiver ATA creation.
4. Add the custom SPL token mint, symbol, and decimals in **Settings**.
5. Transfer enough of that token to the admin wallet for the planned test.

The application supports the standard SPL Token Program. Token-2022 mints are
not supported by the current SDK.

## 3. Create and fund managed wallets

1. Open **New wallets** and create the desired number of wallets.
2. Open **Transfers**.
3. Use **Fund SOL** to send fee reserves to the generated wallets.
4. Use the custom-token funding panel to send each wallet a starting token
   balance.
5. Review balances from the wallet list before continuing.

The admin wallet pays for manual funding transfers. Keep a SOL reserve in it.

## 4. Configure the activity loop

In **Settings**, configure:

- **Interval** — seconds between worker ticks.
- **Min. amount** and **Max. amount** — inclusive integer token-unit range for
  each automated transfer.
- **Bot toggle** — leave it off until the selected cluster, mint, recipients,
  and balances have been reviewed.

The worker chooses two different eligible wallets at random for every tick and
sends a random amount in the configured range.

## 5. Start and monitor

1. Open **Home** to view successful token transfers.
2. Turn the bot on from **Settings** or the Home toggle.
3. Monitor API and worker logs:

   ```bash
   make logs
   ```

4. Use the balance dialogs to inspect SOL and token balances as the test runs.

The worker disables itself when fewer than two eligible wallets remain. It also
marks a wallet as unavailable when it cannot pay SOL fees or lacks the token.

## 6. Stop and recover funds

1. Turn the bot off.
2. Use **Withdraw** on a managed wallet to move SOL or the configured token to
   the admin wallet. A SOL reserve remains for fees when withdrawing all SOL.
3. Verify every transaction signature and final balance before retiring a test.

Never share generated private keys, `.env`, database dumps, or the Fernet key.
For suspected exposure, follow [SECURITY.md](./SECURITY.md).

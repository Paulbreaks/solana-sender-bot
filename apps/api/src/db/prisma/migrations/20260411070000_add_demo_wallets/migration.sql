SET NAMES utf8mb4;

INSERT INTO `wallets` (`pubkey`, `encrypted_privatekey`, `empty_sol`, `empty_token`, `updated_at`)
VALUES
  ('DemoPubkeyWorking1111111111111111111111111', 'fernet:gAAAAA-demo-working', 0, 0, NOW(3)),
  ('DemoPubkeyNoToken111111111111111111111111', 'fernet:gAAAAA-demo-no-token', 0, 1, NOW(3)),
  ('DemoPubkeyNoSol11111111111111111111111111', 'fernet:gAAAAA-demo-no-sol', 1, 0, NOW(3)),
  ('DemoPubkeyNew1111111111111111111111111111', 'fernet:gAAAAA-demo-new', 0, 0, NULL)
ON DUPLICATE KEY UPDATE
  `encrypted_privatekey` = VALUES(`encrypted_privatekey`),
  `empty_sol` = VALUES(`empty_sol`),
  `empty_token` = VALUES(`empty_token`),
  `updated_at` = VALUES(`updated_at`);

SET NAMES utf8mb4;

CREATE TABLE `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL,
  `password` VARCHAR(191) NOT NULL,
  UNIQUE INDEX `users_email_key` (`email`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `wallets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pubkey` VARCHAR(191) NOT NULL,
  `encrypted_privatekey` TEXT NOT NULL,
  `empty_sol` TINYINT(1) NOT NULL DEFAULT 1,
  `empty_token` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NULL,
  UNIQUE INDEX `wallets_pubkey_key` (`pubkey`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `status` ENUM('on', 'off') NOT NULL,
  `time_sec` INT NOT NULL,
  `min_amount` INT NOT NULL,
  `max_amount` INT NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `token` (
  `pubkey` VARCHAR(191) NOT NULL,
  `symbol` VARCHAR(191) NOT NULL,
  `decimal` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`pubkey`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `admin_wallets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pubkey` VARCHAR(191) NOT NULL,
  `encrypted_privatekey` TEXT NOT NULL,
  UNIQUE INDEX `admin_wallets_pubkey_key` (`pubkey`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `amount` DECIMAL(18, 2) NOT NULL,
  `txid` VARCHAR(191) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `errors` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `sender_pubkey` VARCHAR(191) NOT NULL,
  `receiver_pubkey` VARCHAR(191) NOT NULL,
  `text` TEXT NOT NULL,
  `amount` DECIMAL(36, 18) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `users` (`email`, `password`)
VALUES ('admin@usdtx.local', 'demo12345')
ON DUPLICATE KEY UPDATE `email` = VALUES(`email`);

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

INSERT INTO `settings` (`status`, `time_sec`, `min_amount`, `max_amount`)
VALUES ('on', 60, 1, 1000);

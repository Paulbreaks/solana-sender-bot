SET NAMES utf8mb4;

CREATE TABLE `admin_wallets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pubkey` VARCHAR(191) NOT NULL,
  `encrypted_privatekey` TEXT NOT NULL,
  UNIQUE INDEX `admin_wallets_pubkey_key` (`pubkey`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

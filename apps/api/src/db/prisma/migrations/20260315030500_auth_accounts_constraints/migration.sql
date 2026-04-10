SET NAMES utf8mb4;

ALTER TABLE `auth_accounts`
  ADD COLUMN `identity_chain_key` VARCHAR(32)
    GENERATED ALWAYS AS (
      CASE
        WHEN `auth_method` = 'extwallet' THEN COALESCE(`chain`, '')
        ELSE '__no_chain__'
      END
    ) STORED
    COMMENT 'Техническое поле для уникальности auth-идентификатора с учетом chain только для extwallet';

UPDATE `auth_accounts`
SET `is_primary` = NULL
WHERE `is_primary` = 0;

ALTER TABLE `auth_accounts`
  MODIFY `is_primary` TINYINT(1) NULL DEFAULT NULL
    COMMENT 'Основной способ входа: 1 = основной, NULL = дополнительный';

ALTER TABLE `auth_accounts`
  DROP INDEX `uq_auth_accounts_identity`,
  ADD UNIQUE INDEX `uq_auth_accounts_identity` (`auth_method`, `external_id`, `identity_chain_key`),
  ADD UNIQUE INDEX `uq_auth_accounts_primary_user` (`user_id`, `is_primary`);

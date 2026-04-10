SET NAMES utf8mb4;

ALTER TABLE `admins`
  COMMENT = 'Администраторы системы с доступом в админ-панель',
  MODIFY `id` INTEGER NOT NULL AUTO_INCREMENT COMMENT 'Уникальный идентификатор администратора',
  MODIFY `email` VARCHAR(191) NOT NULL COMMENT 'Email для входа. Должен быть уникальным.',
  MODIFY `passwordHash` VARCHAR(191) NOT NULL COMMENT 'Хэш пароля (bcrypt/argon2), пароль в открытом виде не хранится.',
  MODIFY `name` VARCHAR(191) NOT NULL COMMENT 'Отображаемое имя администратора',
  MODIFY `role` ENUM('SUPERADMIN', 'MANAGER', 'OPERATOR') NOT NULL COMMENT 'Роль администратора',
  MODIFY `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE' COMMENT 'Статус аккаунта: активен или неактивен',
  MODIFY `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT 'Дата и время создания записи',
  MODIFY `updatedAt` DATETIME(3) NOT NULL COMMENT 'Дата и время последнего обновления записи';

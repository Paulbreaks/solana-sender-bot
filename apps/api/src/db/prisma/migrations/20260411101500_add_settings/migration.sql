SET NAMES utf8mb4;

CREATE TABLE `settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `status` ENUM('on', 'off') NOT NULL,
  `time_sec` INT NOT NULL,
  `min_amount` INT NOT NULL,
  `max_amount` INT NOT NULL,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `settings` (`status`, `time_sec`, `min_amount`, `max_amount`)
VALUES ('on', 60, 1, 1000);

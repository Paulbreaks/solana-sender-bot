SET NAMES utf8mb4;

INSERT INTO `users` (`email`, `password`)
VALUES ('admin@usdtx.local', 'demo12345')
ON DUPLICATE KEY UPDATE `email` = VALUES(`email`);

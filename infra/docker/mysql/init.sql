-- optional init script
CREATE DATABASE IF NOT EXISTS usdtx_shadow;

-- phpMyAdmin config storage control user (for pma__* tables)
CREATE USER IF NOT EXISTS 'pma'@'%' IDENTIFIED BY 'pma_pass';
GRANT ALL PRIVILEGES ON phpmyadmin.* TO 'pma'@'%';
FLUSH PRIVILEGES;

CREATE DATABASE IF NOT EXISTS `taxi_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `taxi_db`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password` CHAR(32) NOT NULL,
  `role` ENUM('passenger','driver') NOT NULL DEFAULT 'passenger',
  `token` VARCHAR(64) DEFAULT NULL,
  `create_time` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `driver_id` INT UNSIGNED DEFAULT NULL,
  `role` ENUM('passenger','driver') NOT NULL,
  `start` VARCHAR(255) NOT NULL,
  `start_lng` DECIMAL(10,6) DEFAULT NULL,
  `start_lat` DECIMAL(10,6) DEFAULT NULL,
  `end` VARCHAR(255) NOT NULL,
  `end_lng` DECIMAL(10,6) DEFAULT NULL,
  `end_lat` DECIMAL(10,6) DEFAULT NULL,
  `fee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `status` ENUM('pending','accepted','picked_up','finished','cancelled') NOT NULL DEFAULT 'pending',
  `create_time` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  KEY `idx_driver` (`driver_id`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `users` (`username`, `password`, `role`)
VALUES
('passenger1', MD5('123456'), 'passenger'),
('driver1', MD5('123456'), 'driver');

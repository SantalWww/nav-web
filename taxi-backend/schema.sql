CREATE DATABASE IF NOT EXISTS `taxi_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `taxi_db`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password` CHAR(32) NOT NULL,
  `role` ENUM('passenger','driver','admin') NOT NULL DEFAULT 'passenger',
  `phone` VARCHAR(20) DEFAULT NULL,
  `plate` VARCHAR(20) DEFAULT NULL,
  `car_model` VARCHAR(50) DEFAULT NULL,
  `avatar` VARCHAR(255) DEFAULT NULL,
  `balance` DECIMAL(10,2) NOT NULL DEFAULT 10000.00,
  `status` ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  `create_time` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `driver_id` INT UNSIGNED DEFAULT NULL,
  `start` VARCHAR(255) NOT NULL,
  `start_lng` DECIMAL(10,6) DEFAULT NULL,
  `start_lat` DECIMAL(10,6) DEFAULT NULL,
  `end` VARCHAR(255) NOT NULL,
  `end_lng` DECIMAL(10,6) DEFAULT NULL,
  `end_lat` DECIMAL(10,6) DEFAULT NULL,
  `fee` DECIMAL(10,2) NOT NULL DEFAULT 0,
  `status` ENUM('pending','accepted','picked_up','finished','cancelled') NOT NULL DEFAULT 'pending',
  `refund_status` ENUM('none', 'refunded') NOT NULL DEFAULT 'none',
  `create_time` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  KEY `idx_driver` (`driver_id`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `driver_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `name` VARCHAR(50) NOT NULL,
  `price` DECIMAL(10, 2) NOT NULL,
  `type` ENUM('shared', 'disposable') NOT NULL DEFAULT 'shared',
  `create_time` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `order_id` INT NOT NULL,
  `item_id` INT NOT NULL,
  `name` VARCHAR(50) NOT NULL,
  `price` DECIMAL(10, 2) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `create_time` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `transactions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `type` ENUM('recharge', 'withdraw', 'payment', 'income', 'refund', 'adjustment') NOT NULL,
  `amount` DECIMAL(10, 2) NOT NULL,
  `balance_after` DECIMAL(10, 2) NOT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `create_time` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `users` (`username`, `password`, `role`, `balance`)
VALUES
('passenger1', MD5('123456'), 'passenger', 10000.00),
('driver1', MD5('123456'), 'driver', 10000.00);

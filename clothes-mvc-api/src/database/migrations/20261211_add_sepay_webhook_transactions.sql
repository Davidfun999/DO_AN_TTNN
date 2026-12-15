CREATE TABLE IF NOT EXISTS `sepay_webhook_transactions` (
  `sepay_id` bigint unsigned NOT NULL,
  `gateway` varchar(100) NOT NULL,
  `transaction_date` varchar(19) NOT NULL,
  `account_number` varchar(100) NOT NULL,
  `sub_account` varchar(250) DEFAULT NULL,
  `code` varchar(250) DEFAULT NULL,
  `content` text NOT NULL,
  `transfer_type` enum('in','out') NOT NULL,
  `transfer_amount` bigint unsigned NOT NULL,
  `accumulated` bigint unsigned DEFAULT NULL,
  `description` text DEFAULT NULL,
  `reference_code` varchar(255) DEFAULT NULL,
  `payload` json NOT NULL,
  `received_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`sepay_id`),
  KEY `idx_sepay_webhook_code` (`code`),
  KEY `idx_sepay_webhook_account_date` (`account_number`,`transaction_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

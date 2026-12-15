ALTER TABLE `sepay_webhook_transactions`
  ADD COLUMN `order_number` varchar(40) DEFAULT NULL AFTER `sub_account`,
  ADD KEY `idx_sepay_webhook_order_transfer` (`order_number`, `transfer_type`, `account_number`);

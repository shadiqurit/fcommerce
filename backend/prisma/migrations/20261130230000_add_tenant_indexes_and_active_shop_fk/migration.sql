-- CreateIndex
CREATE INDEX `inventory_movements_shop_id_reference_type_reference_id_idx` ON `inventory_movements`(`shop_id`, `reference_type`, `reference_id`);

-- CreateIndex
CREATE INDEX `orders_shop_id_tracking_id_idx` ON `orders`(`shop_id`, `tracking_id`);

-- CreateIndex
CREATE INDEX `payments_shop_id_payment_method_idx` ON `payments`(`shop_id`, `payment_method`);

-- CreateIndex
CREATE INDEX `payments_shop_id_transaction_id_idx` ON `payments`(`shop_id`, `transaction_id`);

-- CreateIndex
CREATE INDEX `shop_members_shop_id_role_idx` ON `shop_members`(`shop_id`, `role`);

-- CreateIndex
CREATE INDEX `users_active_shop_id_idx` ON `users`(`active_shop_id`);

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_active_shop_id_fkey` FOREIGN KEY (`active_shop_id`) REFERENCES `shops`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


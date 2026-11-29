-- AddCheckConstraints
ALTER TABLE `products`
    ADD CONSTRAINT `products_sale_price_nonnegative_check` CHECK (`sale_price` >= 0),
    ADD CONSTRAINT `products_cost_nonnegative_check` CHECK (`cost` >= 0),
    ADD CONSTRAINT `products_price_gte_cost_check` CHECK (`sale_price` >= `cost`),
    ADD CONSTRAINT `products_min_stock_nonnegative_check` CHECK (`min_stock` >= 0);

ALTER TABLE `suppliers`
    ADD CONSTRAINT `suppliers_lead_time_positive_check` CHECK (`lead_time_days` > 0);

ALTER TABLE `inventory`
    ADD CONSTRAINT `inventory_quantity_nonnegative_check` CHECK (`quantity` >= 0);

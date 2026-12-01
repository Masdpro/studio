CREATE UNIQUE INDEX `reviews_order_type_idx` ON `reviews` (`order_id`,`reviewee_type`);--> statement-breakpoint
CREATE INDEX `reviews_reviewee_idx` ON `reviews` (`reviewee_type`,`reviewee_id`);
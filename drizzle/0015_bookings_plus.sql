CREATE TABLE `conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`last_message_at` integer NOT NULL,
	`customer_read_at` integer,
	`provider_read_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `conversations_pair_idx` ON `conversations` (`customer_id`,`provider_id`);--> statement-breakpoint
CREATE INDEX `conversations_provider_idx` ON `conversations` (`provider_id`,`last_message_at`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	`sender_id` text NOT NULL,
	`body` text NOT NULL,
	`booking_id` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `messages_conversation_idx` ON `messages` (`conversation_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `bookings` ADD `paid` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `deposit` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `series_id` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `pay_reminded` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `bookings_series_idx` ON `bookings` (`series_id`);--> statement-breakpoint
ALTER TABLE `service_providers` ADD `latitude` real;--> statement-breakpoint
ALTER TABLE `service_providers` ADD `longitude` real;--> statement-breakpoint
ALTER TABLE `services` ADD `deposit` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Bookings made before deposits were all paid in full when booked.
UPDATE `bookings` SET `paid` = `total`;

CREATE TABLE `weekly_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`context_id` text NOT NULL,
	`week_key` text NOT NULL,
	`week_from` integer NOT NULL,
	`week_to` integer NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_reports_context_week` ON `weekly_reports` (`context_id`,`week_key`);--> statement-breakpoint
-- Saved reports are final: refuse changes and deletes at the database level too.
CREATE TRIGGER `weekly_reports_no_update` BEFORE UPDATE ON `weekly_reports`
BEGIN
	SELECT RAISE(ABORT, 'weekly reports cannot be changed');
END;
--> statement-breakpoint
CREATE TRIGGER `weekly_reports_no_delete` BEFORE DELETE ON `weekly_reports`
BEGIN
	SELECT RAISE(ABORT, 'weekly reports cannot be deleted');
END;

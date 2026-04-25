ALTER TABLE `session_participants` MODIFY COLUMN `userId` int;--> statement-breakpoint
ALTER TABLE `session_participants` ADD `guestName` varchar(255);--> statement-breakpoint
ALTER TABLE `session_participants` ADD `guestToken` varchar(512);--> statement-breakpoint
ALTER TABLE `sessions` ADD `passwordHash` varchar(255);
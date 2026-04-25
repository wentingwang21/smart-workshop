CREATE TABLE `session_sections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`phase` varchar(50) NOT NULL,
	`phaseLabel` varchar(100) NOT NULL,
	`sectionId` varchar(100) NOT NULL,
	`label` varchar(200) NOT NULL,
	`shortLabel` varchar(100) NOT NULL,
	`question` text NOT NULL,
	`tagline` text,
	`minutes` int NOT NULL DEFAULT 8,
	`rank` int NOT NULL DEFAULT 0,
	`aiPrompt` text,
	`aiSeedQuestion` text,
	CONSTRAINT `session_sections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `sessions` ADD `topic` varchar(500);--> statement-breakpoint
ALTER TABLE `sessions` ADD `goalType` varchar(100);
CREATE TABLE `ai_queries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`section` varchar(64) NOT NULL,
	`query` text NOT NULL,
	`response` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ai_queries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `opportunity_map_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`type` enum('problem','persona','opportunity') NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`posX` decimal(10,2) DEFAULT '0',
	`posY` decimal(10,2) DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `opportunity_map_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `roadmap_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`effort` enum('low','medium','high') NOT NULL DEFAULT 'medium',
	`impact` enum('low','medium','high') NOT NULL DEFAULT 'medium',
	`tag` enum('feature','infra','research','gtm') NOT NULL DEFAULT 'feature',
	`rank` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `roadmap_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `section_locks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`section` varchar(64) NOT NULL,
	`isLocked` boolean NOT NULL DEFAULT false,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `section_locks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `session_participants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`userId` int NOT NULL,
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `session_participants_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`code` varchar(8) NOT NULL,
	`moderatorId` int NOT NULL,
	`currentSection` varchar(64) NOT NULL DEFAULT 'problem-definition',
	`status` enum('waiting','active','completed') NOT NULL DEFAULT 'waiting',
	`timerStartedAt` timestamp,
	`timerPausedAt` timestamp,
	`timerElapsedSeconds` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `sticky_notes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`section` varchar(64) NOT NULL,
	`content` text NOT NULL,
	`color` varchar(32) NOT NULL DEFAULT 'yellow',
	`posX` decimal(10,2) NOT NULL DEFAULT '0',
	`posY` decimal(10,2) NOT NULL DEFAULT '0',
	`isPinned` boolean NOT NULL DEFAULT false,
	`cluster` varchar(64),
	`authorId` int NOT NULL,
	`authorName` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sticky_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vision_statements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`forWho` text,
	`theProblem` text,
	`ourProduct` text,
	`thatProvides` text,
	`unlike` text,
	`ourAdvantage` text,
	`finalStatement` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updatedByName` varchar(255),
	CONSTRAINT `vision_statements_id` PRIMARY KEY(`id`),
	CONSTRAINT `vision_statements_sessionId_unique` UNIQUE(`sessionId`)
);

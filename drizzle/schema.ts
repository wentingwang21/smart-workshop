import {
  boolean,
  decimal,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Sessions ────────────────────────────────────────────────────────────────

export const sessions = mysqlTable("sessions", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  code: varchar("code", { length: 8 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }),
  moderatorId: int("moderatorId").notNull(),
  currentSection: varchar("currentSection", { length: 64 }).default("problem-definition").notNull(),
  status: mysqlEnum("status", ["waiting", "active", "completed"]).default("waiting").notNull(),
  timerStartedAt: timestamp("timerStartedAt"),
  timerPausedAt: timestamp("timerPausedAt"),
  timerElapsedSeconds: int("timerElapsedSeconds").default(0).notNull(),
  topic: varchar("topic", { length: 500 }),
  goalType: varchar("goalType", { length: 100 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Session = typeof sessions.$inferSelect;
export type InsertSession = typeof sessions.$inferInsert;

// ─── Session Sections (dynamic, AI-generated per session) ────────────────────

export const sessionSections = mysqlTable("session_sections", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  phase: varchar("phase", { length: 50 }).notNull(),       // context | vision | action
  phaseLabel: varchar("phaseLabel", { length: 100 }).notNull(),
  sectionId: varchar("sectionId", { length: 100 }).notNull(), // slug used as key throughout app
  label: varchar("label", { length: 200 }).notNull(),
  shortLabel: varchar("shortLabel", { length: 100 }).notNull(),
  question: text("question").notNull(),
  tagline: text("tagline"),
  minutes: int("minutes").notNull().default(8),
  rank: int("rank").notNull().default(0),
  aiPrompt: text("aiPrompt"),
  aiSeedQuestion: text("aiSeedQuestion"),
});

export type SessionSection = typeof sessionSections.$inferSelect;
export type InsertSessionSection = typeof sessionSections.$inferInsert;

// ─── Session Participants ─────────────────────────────────────────────────────

export const sessionParticipants = mysqlTable("session_participants", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  userId: int("userId"),
  guestName: varchar("guestName", { length: 255 }),
  guestToken: varchar("guestToken", { length: 512 }),
  joinedAt: timestamp("joinedAt").defaultNow().notNull(),
});

export type SessionParticipant = typeof sessionParticipants.$inferSelect;

// ─── Section Locks ────────────────────────────────────────────────────────────

export const sectionLocks = mysqlTable("section_locks", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  section: varchar("section", { length: 64 }).notNull(),
  isLocked: boolean("isLocked").default(false).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SectionLock = typeof sectionLocks.$inferSelect;

// ─── Sticky Notes ─────────────────────────────────────────────────────────────

export const stickyNotes = mysqlTable("sticky_notes", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  section: varchar("section", { length: 64 }).notNull(),
  content: text("content").notNull(),
  color: varchar("color", { length: 32 }).default("yellow").notNull(),
  posX: decimal("posX", { precision: 10, scale: 2 }).default("0").notNull(),
  posY: decimal("posY", { precision: 10, scale: 2 }).default("0").notNull(),
  isPinned: boolean("isPinned").default(false).notNull(),
  cluster: varchar("cluster", { length: 64 }),
  authorId: int("authorId"),
  authorName: varchar("authorName", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type StickyNote = typeof stickyNotes.$inferSelect;
export type InsertStickyNote = typeof stickyNotes.$inferInsert;

// ─── Vision Statement ─────────────────────────────────────────────────────────

export const visionStatements = mysqlTable("vision_statements", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull().unique(),
  forWho: text("forWho"),
  theProblem: text("theProblem"),
  ourProduct: text("ourProduct"),
  thatProvides: text("thatProvides"),
  unlike: text("unlike"),
  ourAdvantage: text("ourAdvantage"),
  finalStatement: text("finalStatement"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  updatedByName: varchar("updatedByName", { length: 255 }),
});

export type VisionStatement = typeof visionStatements.$inferSelect;

// ─── Opportunity Map Items ────────────────────────────────────────────────────

export const opportunityMapItems = mysqlTable("opportunity_map_items", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  type: mysqlEnum("type", ["problem", "persona", "opportunity"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  posX: decimal("posX", { precision: 10, scale: 2 }).default("0"),
  posY: decimal("posY", { precision: 10, scale: 2 }).default("0"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type OpportunityMapItem = typeof opportunityMapItems.$inferSelect;
export type InsertOpportunityMapItem = typeof opportunityMapItems.$inferInsert;

// ─── Roadmap Items ────────────────────────────────────────────────────────────

export const roadmapItems = mysqlTable("roadmap_items", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  effort: mysqlEnum("effort", ["low", "medium", "high"]).default("medium").notNull(),
  impact: mysqlEnum("impact", ["low", "medium", "high"]).default("medium").notNull(),
  tag: mysqlEnum("tag", ["feature", "infra", "research", "gtm"]).default("feature").notNull(),
  rank: int("rank").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type RoadmapItem = typeof roadmapItems.$inferSelect;
export type InsertRoadmapItem = typeof roadmapItems.$inferInsert;

// ─── AI Queries ───────────────────────────────────────────────────────────────

export const aiQueries = mysqlTable("ai_queries", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  section: varchar("section", { length: 64 }).notNull(),
  query: text("query").notNull(),
  response: text("response"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AiQuery = typeof aiQueries.$inferSelect;

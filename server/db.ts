import { and, asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertSession,
  InsertStickyNote,
  InsertOpportunityMapItem,
  InsertRoadmapItem,
  InsertSessionSection,
  aiQueries,
  opportunityMapItems,
  roadmapItems,
  sectionLocks,
  sessionParticipants,
  sessionSections,
  sessions,
  stickyNotes,
  users,
  visionStatements,
  InsertUser,
} from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

export async function createSession(data: InsertSession) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(sessions).values(data);
  const result = await db.select().from(sessions).where(eq(sessions.code, data.code)).limit(1);
  return result[0];
}

export async function getSessionByCode(code: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(sessions).where(eq(sessions.code, code)).limit(1);
  return result[0];
}

export async function getSessionById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
  return result[0];
}

export async function updateSession(id: number, data: Partial<InsertSession>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(sessions).set(data).where(eq(sessions.id, id));
  return getSessionById(id);
}

export async function getSessionsByModerator(moderatorId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sessions).where(eq(sessions.moderatorId, moderatorId));
}

// ─── Session Participants ─────────────────────────────────────────────────────

export async function joinSession(sessionId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await db
    .select()
    .from(sessionParticipants)
    .where(and(eq(sessionParticipants.sessionId, sessionId), eq(sessionParticipants.userId, userId)))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(sessionParticipants).values({ sessionId, userId });
  }
  const result = await db
    .select()
    .from(sessionParticipants)
    .where(and(eq(sessionParticipants.sessionId, sessionId), eq(sessionParticipants.userId, userId)))
    .limit(1);
  return result[0];
}

export async function joinSessionAsGuest(sessionId: number, guestName: string, guestToken: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db
    .insert(sessionParticipants)
    .values({ sessionId, guestName, guestToken });
  // insertId is unreliable with TiDB/mysql2 — fetch by sessionId + guestName ordered by joinedAt desc
  const inserted = await db
    .select()
    .from(sessionParticipants)
    .where(and(eq(sessionParticipants.sessionId, sessionId), eq(sessionParticipants.guestName, guestName)))
    .orderBy(desc(sessionParticipants.joinedAt))
    .limit(1);
  return inserted[0];
}

export async function getSessionParticipants(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ participant: sessionParticipants, user: users })
    .from(sessionParticipants)
    .leftJoin(users, eq(sessionParticipants.userId, users.id))
    .where(eq(sessionParticipants.sessionId, sessionId));
}

// ─── Section Locks ────────────────────────────────────────────────────────────

export async function getSectionLocks(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sectionLocks).where(eq(sectionLocks.sessionId, sessionId));
}

export async function setSectionLock(sessionId: number, section: string, isLocked: boolean) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await db
    .select()
    .from(sectionLocks)
    .where(and(eq(sectionLocks.sessionId, sessionId), eq(sectionLocks.section, section)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(sectionLocks)
      .set({ isLocked })
      .where(and(eq(sectionLocks.sessionId, sessionId), eq(sectionLocks.section, section)));
  } else {
    await db.insert(sectionLocks).values({ sessionId, section, isLocked });
  }
}

// ─── Sticky Notes ─────────────────────────────────────────────────────────────

export async function createStickyNote(data: InsertStickyNote) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(stickyNotes).values(data);
  // Return the most recently created note in this session
  const all = await db
    .select()
    .from(stickyNotes)
    .where(eq(stickyNotes.sessionId, data.sessionId))
    .orderBy(stickyNotes.createdAt);
  return all[all.length - 1];
}

export async function getStickyNotesBySection(sessionId: number, section: string) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(stickyNotes)
    .where(and(eq(stickyNotes.sessionId, sessionId), eq(stickyNotes.section, section)));
}

export async function getAllStickyNotes(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(stickyNotes).where(eq(stickyNotes.sessionId, sessionId));
}

export async function updateStickyNote(id: number, data: Partial<InsertStickyNote>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(stickyNotes).set(data).where(eq(stickyNotes.id, id));
  const result = await db.select().from(stickyNotes).where(eq(stickyNotes.id, id)).limit(1);
  return result[0];
}

export async function deleteStickyNote(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(stickyNotes).where(eq(stickyNotes.id, id));
}

// ─── Vision Statement ─────────────────────────────────────────────────────────

export async function getVisionStatement(sessionId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(visionStatements)
    .where(eq(visionStatements.sessionId, sessionId))
    .limit(1);
  return result[0];
}

export async function upsertVisionStatement(
  sessionId: number,
  data: Partial<typeof visionStatements.$inferInsert>,
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await getVisionStatement(sessionId);
  if (existing) {
    await db.update(visionStatements).set(data).where(eq(visionStatements.sessionId, sessionId));
  } else {
    await db.insert(visionStatements).values({ sessionId, ...data });
  }
  return getVisionStatement(sessionId);
}

// ─── Opportunity Map ──────────────────────────────────────────────────────────

export async function getOpportunityMapItems(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(opportunityMapItems)
    .where(eq(opportunityMapItems.sessionId, sessionId));
}

export async function createOpportunityMapItem(data: InsertOpportunityMapItem) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(opportunityMapItems).values(data);
  const all = await getOpportunityMapItems(data.sessionId);
  return all[all.length - 1];
}

export async function updateOpportunityMapItem(
  id: number,
  data: Partial<InsertOpportunityMapItem>,
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(opportunityMapItems).set(data).where(eq(opportunityMapItems.id, id));
  const result = await db
    .select()
    .from(opportunityMapItems)
    .where(eq(opportunityMapItems.id, id))
    .limit(1);
  return result[0];
}

export async function deleteOpportunityMapItem(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(opportunityMapItems).where(eq(opportunityMapItems.id, id));
}

// ─── Roadmap Items ────────────────────────────────────────────────────────────

export async function getRoadmapItems(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(roadmapItems).where(eq(roadmapItems.sessionId, sessionId));
}

export async function createRoadmapItem(data: InsertRoadmapItem) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(roadmapItems).values(data);
  const all = await getRoadmapItems(data.sessionId);
  return all[all.length - 1];
}

export async function updateRoadmapItem(id: number, data: Partial<InsertRoadmapItem>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(roadmapItems).set(data).where(eq(roadmapItems.id, id));
  const result = await db.select().from(roadmapItems).where(eq(roadmapItems.id, id)).limit(1);
  return result[0];
}

export async function deleteRoadmapItem(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(roadmapItems).where(eq(roadmapItems.id, id));
}

// ─── AI Queries ───────────────────────────────────────────────────────────────

export async function saveAiQuery(
  sessionId: number,
  section: string,
  query: string,
  response: string,
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(aiQueries).values({ sessionId, section, query, response });
}

export async function getAiQueries(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(aiQueries).where(eq(aiQueries.sessionId, sessionId));
}

/** Returns the most recent AI query row for a given session + section. */
export async function getLatestAiQueryBySection(sessionId: number, section: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(aiQueries)
    .where(and(eq(aiQueries.sessionId, sessionId), eq(aiQueries.section, section)))
    .orderBy(desc(aiQueries.createdAt))
    .limit(1);
  return result[0];
}

/** Overwrites the response text of an existing AI query row (moderator edit). */
export async function updateAiQueryResponse(id: number, response: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(aiQueries).set({ response }).where(eq(aiQueries.id, id));
}

// ─── Session Sections ─────────────────────────────────────────────────────────

export async function getSessionSections(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(sessionSections)
    .where(eq(sessionSections.sessionId, sessionId))
    .orderBy(asc(sessionSections.rank));
}

export async function bulkCreateSessionSections(
  sessionId: number,
  sections: Omit<InsertSessionSection, "sessionId">[],
) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.insert(sessionSections).values(sections.map((s) => ({ ...s, sessionId })));
}

export async function updateSessionSection(id: number, data: Partial<InsertSessionSection>) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.update(sessionSections).set(data).where(eq(sessionSections.id, id));
}

export async function deleteSessionSection(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.delete(sessionSections).where(eq(sessionSections.id, id));
}

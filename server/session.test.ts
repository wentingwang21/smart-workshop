import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock the database module with correct function names
vi.mock("./db", () => ({
  getDb: vi.fn().mockResolvedValue(null),
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
  createSession: vi.fn().mockResolvedValue({
    id: 1,
    code: "ABCD12",
    title: "Test Session",
    moderatorId: 1,
    currentSection: "customer-painpoints",
    status: "waiting",
    timerElapsedSeconds: 0,
    timerStartedAt: null,
    timerPausedAt: null,
  }),
  getSessionById: vi.fn().mockResolvedValue({
    id: 1,
    code: "ABCD12",
    title: "Test Session",
    moderatorId: 1,
    currentSection: "customer-painpoints",
    status: "waiting",
    timerElapsedSeconds: 0,
    timerStartedAt: null,
    timerPausedAt: null,
  }),
  getSessionByCode: vi.fn().mockResolvedValue({
    id: 1,
    code: "ABCD12",
    title: "Test Session",
    moderatorId: 1,
    currentSection: "customer-painpoints",
    status: "waiting",
    timerElapsedSeconds: 0,
    timerStartedAt: null,
    timerPausedAt: null,
  }),
  updateSession: vi.fn().mockResolvedValue(undefined),
  getSessionsByModerator: vi.fn().mockResolvedValue([]),
  joinSession: vi.fn().mockResolvedValue({ id: 1 }),
  joinSessionAsGuest: vi.fn().mockResolvedValue({ id: 2 }),
  getSessionParticipants: vi.fn().mockResolvedValue([]),
  getSectionLocks: vi.fn().mockResolvedValue([]),
  setSectionLock: vi.fn().mockResolvedValue(undefined),
  // Notes
  getStickyNotesBySection: vi.fn().mockResolvedValue([]),
  getAllStickyNotes: vi.fn().mockResolvedValue([]),
  createStickyNote: vi.fn().mockResolvedValue({
    id: 1,
    sessionId: 1,
    section: "customer-painpoints",
    content: "Test note",
    color: "amber",
    posX: "100",
    posY: "100",
    isPinned: false,
    authorName: "Test User",
    createdAt: new Date(),
  }),
  updateStickyNote: vi.fn().mockResolvedValue(undefined),
  deleteStickyNote: vi.fn().mockResolvedValue(undefined),
  // Vision
  getVisionStatement: vi.fn().mockResolvedValue(null),
  upsertVisionStatement: vi.fn().mockResolvedValue(undefined),
  // Opportunity
  getOpportunityMapItems: vi.fn().mockResolvedValue([]),
  createOpportunityMapItem: vi.fn().mockResolvedValue({
    id: 1,
    sessionId: 1,
    type: "problem",
    title: "Test Problem",
    description: null,
  }),
  updateOpportunityMapItem: vi.fn().mockResolvedValue(undefined),
  deleteOpportunityMapItem: vi.fn().mockResolvedValue(undefined),
  // Roadmap
  getRoadmapItems: vi.fn().mockResolvedValue([]),
  createRoadmapItem: vi.fn().mockResolvedValue({
    id: 1,
    sessionId: 1,
    title: "Test Feature",
    description: null,
    effort: "low",
    impact: "high",
    tag: "feature",
  }),
  updateRoadmapItem: vi.fn().mockResolvedValue(undefined),
  deleteRoadmapItem: vi.fn().mockResolvedValue(undefined),
  // AI
  saveAiQuery: vi.fn().mockResolvedValue(undefined),
  getAiQueries: vi.fn().mockResolvedValue([]),
  getLatestAiQueryBySection: vi.fn().mockResolvedValue(null),
  updateAiQueryResponse: vi.fn().mockResolvedValue(undefined),
  // Summary
  getSessionSummary: vi.fn().mockResolvedValue({
    session: { id: 1, title: "Test", code: "ABCD12" },
    vision: null,
    notes: [],
    roadmap: [],
    opportunity: [],
  }),
}));

// Mock LLM
vi.mock("./_core/llm", () => ({
  invokeLLM: vi.fn().mockResolvedValue({
    choices: [{ message: { content: "AI response about marketing data products" } }],
  }),
}));

function createMockContext(userId = 1, userName = "Test User"): TrpcContext {
  return {
    user: {
      id: userId,
      openId: `user-${userId}`,
      name: userName,
      email: `user${userId}@test.com`,
      loginMethod: "manus",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    guest: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn(), cookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("session router", () => {
  it("creates a session and returns session data", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.session.create({ title: "Test Session", password: "secure123" });
    expect(result).toHaveProperty("id");
    expect(result).toHaveProperty("code");
    expect(result.title).toBe("Test Session");
  });

  it("gets a session by id", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.session.get({ sessionId: 1 });
    expect(result).toHaveProperty("id", 1);
    expect(result).toHaveProperty("currentSection", "customer-painpoints");
  });

  it("returns participants list", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.session.getParticipants({ sessionId: 1 });
    expect(Array.isArray(result)).toBe(true);
  });

  it("returns section locks", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.session.getSectionLocks({ sessionId: 1 });
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("notes router", () => {
  it("lists notes for a section", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.notes.list({ sessionId: 1, section: "customer-painpoints" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("creates a note", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.notes.create({
      sessionId: 1,
      section: "customer-painpoints",
      content: "Test note",
      color: "amber",
      posX: 100,
      posY: 100,
    });
    expect(result).toHaveProperty("id");
    expect(result.content).toBe("Test note");
  });
});

describe("vision router", () => {
  it("gets vision (returns null when not set)", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.vision.get({ sessionId: 1 });
    expect(result).toBeNull();
  });

  it("updates vision fields without throwing", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.vision.update({ sessionId: 1, forWho: "Marketing teams", theProblem: "Fragmented data" }),
    ).resolves.not.toThrow();
  });

  it("synthesise: reads all 4 discovery sections and returns AI response", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.vision.synthesise({ sessionId: 1 });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
    expect(result.response.length).toBeGreaterThan(0);
  });

  it("synthesise: accepts moderator-edited insights as overrides", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.vision.synthesise({
      sessionId: 1,
      editedInsights: { "customer-painpoints": "Edited insight text" },
      editedGapAnalysis: { "customer-painpoints": "Edited gap analysis" },
    });
    expect(result).toHaveProperty("response");
  });
});

describe("ai.updateInsight", () => {
  it("allows moderator to update an AI insight for a section", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.ai.updateInsight({
      sessionId: 1,
      section: "customer-painpoints",
      response: "Updated insight content",
    });
    expect(result).toHaveProperty("success", true);
  });

  it("creates a new row if no existing AI insight for that section", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    // getLatestAiQueryBySection returns null by default in mock
    const result = await caller.ai.updateInsight({
      sessionId: 1,
      section: "differentiation",
      response: "New insight for differentiation",
    });
    expect(result).toHaveProperty("success", true);
  });
});

describe("opportunity router", () => {
  it("lists opportunity items", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.opportunity.list({ sessionId: 1 });
    expect(Array.isArray(result)).toBe(true);
  });

  it("creates an opportunity item", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.opportunity.create({
      sessionId: 1,
      type: "problem",
      title: "Data fragmentation",
    });
    expect(result).toHaveProperty("id");
    expect(result.type).toBe("problem");
  });
});

describe("roadmap router", () => {
  it("lists roadmap items", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.roadmap.list({ sessionId: 1 });
    expect(Array.isArray(result)).toBe(true);
  });

  it("creates a roadmap item with correct effort/impact", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.roadmap.create({
      sessionId: 1,
      title: "Unified data connector",
      effort: "low",
      impact: "high",
      tag: "feature",
    });
    expect(result).toHaveProperty("id");
    expect(result.effort).toBe("low");
    expect(result.impact).toBe("high");
    expect(result.tag).toBe("feature");
  });
});

describe("ai router", () => {
  it("returns AI suggestions for a section", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.ai.getSuggestions({ section: "differentiation" });
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("queries AI with context and returns response", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.ai.query({
      sessionId: 1,
      section: "differentiation",
      query: "What are the main competitors in marketing analytics?",
    });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
    expect(result.response.length).toBeGreaterThan(0);
  });
});

describe("auth router", () => {
  it("returns current user when authenticated", async () => {
    const ctx = createMockContext(1, "Test User");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toHaveProperty("id", 1);
    expect(result?.name).toBe("Test User");
  });

  it("clears session cookie on logout", async () => {
    const clearedCookies: string[] = [];
    const ctx: TrpcContext = {
      ...createMockContext(),
      res: {
        clearCookie: (name: string) => clearedCookies.push(name),
      } as unknown as TrpcContext["res"],
    };
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result.success).toBe(true);
    expect(clearedCookies).toHaveLength(1);
  });
});

describe("execution router", () => {
  it("execution.synthesise returns a response string", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.execution.synthesise({ sessionId: 1 });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
    expect(result.response.length).toBeGreaterThan(0);
  });

  it("execution.synthesise accepts optional editedInsights and editedVisionStatement", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.execution.synthesise({
      sessionId: 1,
      editedInsights: { "channel-mix": "Custom insight text" },
      editedVisionStatement: "Our vision is to transform marketing measurement.",
    });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
  });

  it("execution.generateFinalReport returns a response string", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.execution.generateFinalReport({ sessionId: 1 });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
    expect(result.response.length).toBeGreaterThan(0);
  });

  it("execution.generateFinalReport accepts optional vision and execution text", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.execution.generateFinalReport({
      sessionId: 1,
      editedVisionStatement: "Our vision is to transform marketing measurement.",
      editedExecutionRoadmap: "Phase 1: Audit. Phase 2: Implement. Phase 3: Measure.",
    });
    expect(result).toHaveProperty("response");
    expect(typeof result.response).toBe("string");
  });

  it("execution.generateSlides returns slides array", async () => {
    // Mock invokeLLM to return a valid JSON slides response
    const { invokeLLM } = await import("./_core/llm");
    (invokeLLM as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      choices: [{
        message: {
          content: JSON.stringify({
            slides: [
              { title: "Title Slide", subtitle: "Workshop Output", layout: "title", content: "Marketing Vision Board", notes: null },
              { title: "Vision Statement", subtitle: null, layout: "bullets", content: "Our vision is to transform marketing measurement.", notes: "Discuss with team" },
            ],
          }),
        },
      }],
    });
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.execution.generateSlides({
      sessionId: 1,
      finalReportText: "Final report content here.",
    });
    expect(result).toHaveProperty("slides");
    expect(Array.isArray(result.slides)).toBe(true);
    expect(result.slides.length).toBeGreaterThan(0);
  });
});

import { z } from "zod";
import { createHash } from "crypto";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, sessionProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";
import { signGuestToken, GUEST_COOKIE_NAME } from "./_core/guestAuth";
import {
  createSession,
  createStickyNote,
  createOpportunityMapItem,
  createRoadmapItem,
  deleteOpportunityMapItem,
  deleteRoadmapItem,
  deleteStickyNote,
  getAllStickyNotes,
  getAiQueries,
  getOpportunityMapItems,
  getRoadmapItems,
  getSessionByCode,
  getSessionById,
  getSessionParticipants,
  getSessionsByModerator,
  getSectionLocks,
  getSessionSections,
  bulkCreateSessionSections,
  updateSessionSection,
  deleteSessionSection,
  getStickyNotesBySection,
  getVisionStatement,
  joinSession,
  joinSessionAsGuest,
  saveAiQuery,
  setSectionLock,
  updateOpportunityMapItem,
  updateRoadmapItem,
  updateSession,
  updateStickyNote,
  upsertVisionStatement,
  getLatestAiQueryBySection,
  updateAiQueryResponse,
} from "./db";
import { customAlphabet } from "nanoid";

const generateCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

function hashPassword(password: string): string {
  return createHash("sha256").update(password + "visionboard_salt").digest("hex");
}

import type { TrpcContext } from "./_core/context";
import type { Session } from "../drizzle/schema";

function assertIsModerator(session: Session | null | undefined, ctx: TrpcContext): void {
  if (!session) throw new Error("Session not found");
  if (ctx.user && session.moderatorId === ctx.user.id) return;
  if (ctx.guest?.role === "moderator" && ctx.guest.sessionId === session.id) return;
  throw new Error("Unauthorized");
}

// Legacy hardcoded sections — used as fallback for sessions created before dynamic sections
const SECTIONS = [
  { sectionId: "customer-painpoints", phase: "context", phaseLabel: "Context", label: "Customer Pain Points", shortLabel: "Pain Points", minutes: 10, rank: 0 },
  { sectionId: "target-audience", phase: "context", phaseLabel: "Context", label: "Target Audience", shortLabel: "Audience", minutes: 8, rank: 1 },
  { sectionId: "differentiation", phase: "context", phaseLabel: "Context", label: "Competitive Landscape", shortLabel: "Competition", minutes: 8, rank: 2 },
  { sectionId: "value-and-impact", phase: "vision", phaseLabel: "Vision", label: "Value & Impact", shortLabel: "Value", minutes: 8, rank: 3 },
  { sectionId: "mvp-focus", phase: "action", phaseLabel: "Action", label: "MVP Scope", shortLabel: "MVP", minutes: 10, rank: 4 },
  { sectionId: "data-inputs", phase: "action", phaseLabel: "Action", label: "Data & Infrastructure", shortLabel: "Data", minutes: 8, rank: 5 },
  { sectionId: "critical-outputs", phase: "action", phaseLabel: "Action", label: "Key Deliverables", shortLabel: "Outputs", minutes: 8, rank: 6 },
];

const STRUCTURED_FORMAT_INSTRUCTION = `
Format: exactly 4 ## headings. Under each heading: exactly 5 bullet points (use - prefix). Each bullet: max 12 words, followed by a source citation in markdown link format like ([Source Name](https://...)) using a real, publicly accessible URL. No prose sentences. No preamble. No padding.`;

// Legacy prompts for hardcoded sections (marketing effectiveness)
const SECTION_PROMPTS: Record<string, string> = {
  "customer-painpoints":
    `Surface the 3 sharpest pain points marketers face without an MMM: attribution gaps, data fragmentation, inability to prove ROI. One stat per pain point. Be blunt.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "target-audience":
    `Name the 3 most important buyer/user personas for a marketing effectiveness SaaS at mid-market brands (£20M–£500M). For each: job title, top frustration, what they'd pay for.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "value-and-impact":
    `Quantify the value of better marketing measurement in 3 dimensions: time saved, budget efficiency %, cost vs. traditional MMM (£150K–£500K/year). Use specific numbers.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "differentiation":
    `Compare 3–4 key competitors (Northbeam, Triple Whale, Measured, agency MMM). For each: their key weakness. Then name 2 gaps a causal-inference-native product uniquely owns.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "mvp-focus":
    `Define the MVP in 3 areas: (1) the one core value loop, (2) must-have features for first paying customer, (3) explicitly out-of-scope. Keep it decision-ready.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "data-inputs":
    `List (1) 4 table-stakes integrations, (2) top 3 data quality pitfalls, (3) minimum data history needed for meaningful analysis. Bullet points only.${STRUCTURED_FORMAT_INSTRUCTION}`,
  "critical-outputs":
    `Define 3 outputs that drive actual decisions: channel contribution scores, budget reallocation recommendations, incrementality flags. What does each look like for a CMO vs. an analyst?${STRUCTURED_FORMAT_INSTRUCTION}`,
};

// ─── Section generation prompt ────────────────────────────────────────────────

const GOAL_TYPE_DESCRIPTIONS: Record<string, string> = {
  "product-strategy": "defining a product vision and building a development roadmap",
  "project-planning": "agreeing scope, milestones, and owners for a project",
  "team-decision": "aligning a group on a shared choice (activity, vendor, or approach)",
  "retrospective": "reviewing what happened and agreeing on improvements going forward",
  "brainstorm": "generating and prioritising ideas around a theme",
  "custom": "a custom workshop — infer the best structure from the topic description",
};

function buildSectionGenerationPrompt(topic: string, goalType: string): string {
  const goalDesc = GOAL_TYPE_DESCRIPTIONS[goalType] ?? goalType;
  return `You are a workshop design expert. Design a structured workshop session for the following:

Topic: "${topic}"
Goal type: ${goalDesc}

Generate exactly 7 sections organised into 3 phases using the Context → Vision → Action framework:
- Context (3 sections): understand the current landscape, who is involved, constraints
- Vision (1 section): define what success looks like, the goal or desired outcome
- Action (3 sections): agree how to get there — options, priorities, next steps

Return a JSON array of 7 section objects. Each object must have:
- "phase": "context" | "vision" | "action"
- "phaseLabel": "Context" | "Vision" | "Action"
- "sectionId": a lowercase hyphenated slug (e.g. "team-constraints")
- "label": full section name (3–5 words)
- "shortLabel": abbreviated name for nav (1–2 words) — must describe the section's CONTENT or OUTCOME, never repeat the phase name. For vision-phase sections use words like "Value", "Goals", "Outcomes", "Ambition", "Impact". For context sections use words like "Landscape", "Audience", "Constraints". For action sections use words like "Priorities", "Plan", "Scope", "Risks".
- "question": the key question this section answers (one sentence, ends with ?)
- "tagline": a short facilitator prompt shown to participants (1–2 sentences)
- "minutes": suggested time (8–12)
- "rank": 0-based index
- "aiPrompt": a detailed instruction for the AI research assistant specific to this section and topic (2–3 sentences, tells Claude what research to surface for this section)
- "aiSeedQuestion": a default question the AI will auto-answer when participants enter this section (one sentence)

Rules:
- Make all content specific to the topic — avoid generic placeholders
- The Vision section should feel aspirational, not analytical
- Action sections should be concrete and decision-oriented
- aiPrompt must mention the topic explicitly
- shortLabel must NEVER be "Vision", "Context", or "Action" — those are phase names, not section names

Return ONLY the JSON array.`;
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── Session ───────────────────────────────────────────────────────────────

  session: router({
    // Returns DB sections for dynamic sessions, falls back to hardcoded for legacy sessions
    getSections: publicProcedure
      .input(z.object({ sessionId: z.number().optional() }))
      .query(async ({ input }) => {
        if (input.sessionId) {
          const dbSections = await getSessionSections(input.sessionId);
          if (dbSections.length > 0) return dbSections;
        }
        return SECTIONS;
      }),

    // Preview AI-generated sections before creating a session (no DB write)
    generateSections: publicProcedure
      .input(z.object({ topic: z.string().min(1), goalType: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const prompt = buildSectionGenerationPrompt(input.topic, input.goalType);
        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a workshop design expert. Return only valid JSON — no markdown fences, no explanation." },
            { role: "user", content: prompt },
          ],
        });
        const raw = typeof response.choices[0].message.content === "string"
          ? response.choices[0].message.content.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim()
          : "[]";
        let sections: unknown[] = [];
        try {
          const parsed = JSON.parse(raw) as unknown;
          sections = Array.isArray(parsed) ? parsed : ((parsed as { sections?: unknown[] }).sections ?? []);
        } catch { sections = []; }
        return sections;
      }),

    // Moderator updates a section before/during session
    updateSectionItem: sessionProcedure
      .input(z.object({
        id: z.number(),
        label: z.string().optional(),
        shortLabel: z.string().optional(),
        question: z.string().optional(),
        tagline: z.string().optional(),
        minutes: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { id, ...data } = input;
        await updateSessionSection(id, data);
        return { success: true };
      }),

    deleteSectionItem: sessionProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await deleteSessionSection(input.id);
        return { success: true };
      }),

    create: publicProcedure
      .input(z.object({
        title: z.string().min(1),
        password: z.string().min(1),
        moderatorName: z.string().min(1),
        topic: z.string().optional(),
        goalType: z.string().optional(),
        sections: z.array(z.object({
          phase: z.string(),
          phaseLabel: z.string(),
          sectionId: z.string(),
          label: z.string(),
          shortLabel: z.string(),
          question: z.string(),
          tagline: z.string().optional().nullable(),
          minutes: z.number(),
          rank: z.number(),
          aiPrompt: z.string().optional().nullable(),
          aiSeedQuestion: z.string().optional().nullable(),
        })).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const code = generateCode();
        const firstSectionId = input.sections?.[0]?.sectionId ?? "customer-painpoints";
        const session = await createSession({
          title: input.title,
          code,
          passwordHash: hashPassword(input.password),
          moderatorId: 0,
          currentSection: firstSectionId,
          status: "waiting",
          timerElapsedSeconds: 0,
          topic: input.topic,
          goalType: input.goalType,
        });
        if (!session) throw new Error("Failed to create session.");

        // Persist dynamic sections if provided
        if (input.sections && input.sections.length > 0) {
          await bulkCreateSessionSections(session.id, input.sections);
        }

        // Create a participant record for the moderator using a temp token, then replace
        const tempToken = "temp";
        const participant = await joinSessionAsGuest(session.id, input.moderatorName.trim(), tempToken);
        if (!participant) throw new Error("Failed to create moderator participant.");

        const moderatorToken = await signGuestToken({
          type: "guest",
          sessionId: session.id,
          guestName: input.moderatorName.trim(),
          participantId: participant.id,
          role: "moderator",
        });

        // Update participant record with the real token
        const db = await (await import("./db")).getDb();
        if (db) {
          const { sessionParticipants } = await import("../drizzle/schema");
          const { eq } = await import("drizzle-orm");
          await db.update(sessionParticipants).set({ guestToken: moderatorToken }).where(eq(sessionParticipants.id, participant.id));
        }

        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(GUEST_COOKIE_NAME, moderatorToken, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000});

        return { ...session, participantId: participant.id };
      }),

    // Public join for guests — verifies session code + password, issues guest cookie
    joinAsGuest: publicProcedure
      .input(z.object({ code: z.string(), guestName: z.string().min(1), password: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionByCode(input.code.toUpperCase());
        if (!session) throw new Error("Session not found. Check the code and try again.");
        if (session.passwordHash && session.passwordHash !== hashPassword(input.password)) {
          throw new Error("Incorrect session password.");
        }
        // Create a temporary guest token placeholder, then sign the real one with participantId
        const tempToken = "temp";
        const participant = await joinSessionAsGuest(session.id, input.guestName.trim(), tempToken);
        if (!participant) throw new Error("Failed to join session.");
        const guestToken = await signGuestToken({
          type: "guest",
          sessionId: session.id,
          guestName: input.guestName.trim(),
          participantId: participant.id,
        });
        // Update participant with real token
        const db = await (await import("./db")).getDb();
        if (db) {
          const { sessionParticipants } = await import("../drizzle/schema");
          const { eq } = await import("drizzle-orm");
          await db.update(sessionParticipants).set({ guestToken }).where(eq(sessionParticipants.id, participant.id));
        }
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(GUEST_COOKIE_NAME, guestToken, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000});
        return { sessionId: session.id, guestName: input.guestName.trim() };
      }),

    // Moderator join (Manus auth) — kept for backward compat
    join: protectedProcedure
      .input(z.object({ code: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionByCode(input.code.toUpperCase());
        if (!session) throw new Error("Session not found");
        await joinSession(session.id, ctx.user.id);
        return session;
      }),

    get: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getSessionById(input.sessionId);
      }),

    getByCode: publicProcedure
      .input(z.object({ code: z.string() }))
      .query(async ({ input }) => {
        return getSessionByCode(input.code.toUpperCase());
      }),

    getMySessions: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return [];
      return getSessionsByModerator(ctx.user.id);
    }),

    getParticipants: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getSessionParticipants(input.sessionId);
      }),

    getMyRole: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (ctx.user) {
          const session = await getSessionById(input.sessionId);
          if (session?.moderatorId === ctx.user.id) return { role: "moderator" as const };
          return { role: "participant" as const };
        }
        if (ctx.guest?.sessionId === input.sessionId && ctx.guest?.role === "moderator") {
          return { role: "moderator" as const };
        }
        return { role: "participant" as const };
      }),

    updateSection: sessionProcedure
      .input(z.object({ sessionId: z.number(), section: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionById(input.sessionId);
        assertIsModerator(session, ctx);
        return updateSession(input.sessionId, { currentSection: input.section });
      }),

    updateStatus: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          status: z.enum(["waiting", "active", "completed"]),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionById(input.sessionId);
        assertIsModerator(session, ctx);
        const updates: Record<string, unknown> = { status: input.status };
        if (input.status === "active" && !session!.timerStartedAt) {
          updates.timerStartedAt = new Date();
        }
        return updateSession(input.sessionId, updates as Parameters<typeof updateSession>[1]);
      }),

    updateTimer: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          action: z.enum(["start", "pause", "reset"]),
          elapsedSeconds: z.number().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionById(input.sessionId);
        assertIsModerator(session, ctx);
        const now = new Date();
        if (input.action === "start") {
          return updateSession(input.sessionId, {
            timerStartedAt: now,
            timerPausedAt: undefined,
          });
        } else if (input.action === "pause") {
          return updateSession(input.sessionId, {
            timerPausedAt: now,
            timerElapsedSeconds: input.elapsedSeconds ?? session!.timerElapsedSeconds,
          });
        } else {
          return updateSession(input.sessionId, {
            timerStartedAt: undefined,
            timerPausedAt: undefined,
            timerElapsedSeconds: 0,
          });
        }
      }),

    getSectionLocks: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getSectionLocks(input.sessionId);
      }),

    setSectionLock: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          section: z.string(),
          isLocked: z.boolean(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionById(input.sessionId);
        assertIsModerator(session, ctx);
        await setSectionLock(input.sessionId, input.section, input.isLocked);
        return { success: true };
      }),

    getSummary: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        const [session, vision, notes, roadmap, opportunity] = await Promise.all([
          getSessionById(input.sessionId),
          getVisionStatement(input.sessionId),
          getAllStickyNotes(input.sessionId),
          getRoadmapItems(input.sessionId),
          getOpportunityMapItems(input.sessionId),
        ]);
        return { session, vision, notes, roadmap, opportunity };
      }),
  }),

  // ─── Sticky Notes ──────────────────────────────────────────────────────────

  notes: router({
    list: publicProcedure
      .input(z.object({ sessionId: z.number(), section: z.string() }))
      .query(async ({ input }) => {
        return getStickyNotesBySection(input.sessionId, input.section);
      }),

    listAll: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getAllStickyNotes(input.sessionId);
      }),

    create: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          section: z.string(),
          content: z.string().min(1),
          color: z.string().default("yellow"),
          posX: z.number().default(0),
          posY: z.number().default(0),
          cluster: z.string().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const authorName = ctx.user?.name ?? ctx.guest?.guestName ?? "Anonymous";
        const authorId = ctx.user?.id ?? undefined;
        return createStickyNote({
          sessionId: input.sessionId,
          section: input.section,
          content: input.content,
          color: input.color,
          posX: String(input.posX),
          posY: String(input.posY),
          cluster: input.cluster,
          authorId,
          authorName,
        });
      }),

    update: sessionProcedure
      .input(
        z.object({
          id: z.number(),
          content: z.string().optional(),
          color: z.string().optional(),
          posX: z.number().optional(),
          posY: z.number().optional(),
          isPinned: z.boolean().optional(),
          cluster: z.string().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const { id, posX, posY, ...rest } = input;
        const updateData: Record<string, unknown> = { ...rest };
        if (posX !== undefined) updateData.posX = String(posX);
        if (posY !== undefined) updateData.posY = String(posY);
        return updateStickyNote(id, updateData as Parameters<typeof updateStickyNote>[1]);
      }),

    delete: sessionProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await deleteStickyNote(input.id);
        return { success: true };
      }),
  }),

  // ─── Vision Statement ──────────────────────────────────────────────────────

  vision: router({
    get: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getVisionStatement(input.sessionId);
      }),

    update: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          forWho: z.string().optional(),
          theProblem: z.string().optional(),
          ourProduct: z.string().optional(),
          thatProvides: z.string().optional(),
          unlike: z.string().optional(),
          ourAdvantage: z.string().optional(),
          finalStatement: z.string().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const { sessionId, ...data } = input;
        const updatedByName = ctx.user?.name ?? ctx.guest?.guestName ?? "Anonymous";
        return upsertVisionStatement(sessionId, { ...data, updatedByName });
      }),

    /**
     * Dedicated vision synthesis procedure.
     * Reads all sticky notes from the 4 discovery sections directly (primary source).
     * Also collects any saved AI insights / gap analyses as supplementary context.
     * Accepts optional moderator-edited AI content overrides from the frontend.
     */
    synthesise: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          // Optional moderator-edited AI insight overrides keyed by section ID
          editedInsights: z.record(z.string(), z.string()).optional(),
          // Optional moderator-edited gap analysis text
          editedGapAnalysis: z.record(z.string(), z.string()).optional(),
        }),
      )
      .mutation(async ({ input }) => {
        // Load dynamic sections, fall back to legacy hardcoded for old sessions
        const allDbSections = await getSessionSections(input.sessionId);
        const session = await getSessionById(input.sessionId);
        const topic = session?.topic ?? "marketing effectiveness";

        const visionSections = allDbSections.length > 0
          ? allDbSections.filter((s) => s.phase === "context" || s.phase === "vision")
          : [
              { sectionId: "customer-painpoints", label: "Customer Pain Points" },
              { sectionId: "target-audience", label: "Target Audience" },
              { sectionId: "value-and-impact", label: "Value & Impact" },
              { sectionId: "differentiation", label: "Differentiation" },
            ];

        const VISION_SECTIONS = visionSections.map((s) => ({
          id: "sectionId" in s ? s.sectionId : (s as { sectionId: string }).sectionId,
          label: s.label,
        }));

        // ── 1. Collect all sticky notes from context + vision sections ──────────
        const notesBySection = await Promise.all(
          VISION_SECTIONS.map(async (sec) => {
            const notes = await getStickyNotesBySection(input.sessionId, sec.id);
            return { ...sec, notes };
          }),
        );

        // ── 2. Collect latest saved AI insights for each section ───────────────
        const aiInsightsBySection = await Promise.all(
          VISION_SECTIONS.map(async (sec) => {
            if (input.editedInsights?.[sec.id]) {
              return { ...sec, insight: input.editedInsights[sec.id] };
            }
            const row = await getLatestAiQueryBySection(input.sessionId, sec.id);
            return { ...sec, insight: row?.response ?? null };
          }),
        );

        // ── 3. Collect latest gap analysis for each section ───────────────────
        const gapAnalysisBySection = await Promise.all(
          VISION_SECTIONS.map(async (sec) => {
            if (input.editedGapAnalysis?.[sec.id]) {
              return { ...sec, gap: input.editedGapAnalysis[sec.id] };
            }
            const row = await getLatestAiQueryBySection(input.sessionId, `${sec.id}-gap`);
            return { ...sec, gap: row?.response ?? null };
          }),
        );

        // ── 4. Build the synthesis prompt ─────────────────────────────────────
        const humanNotesBlock = notesBySection
          .map((sec) => {
            if (sec.notes.length === 0) return `### ${sec.label}\n(No notes submitted)`;
            const noteLines = sec.notes.map((n) => `  - ${n.content}`).join("\n");
            return `### ${sec.label}\n${noteLines}`;
          })
          .join("\n\n");

        const aiSupplementBlock = aiInsightsBySection
          .map((sec) => {
            const gapEntry = gapAnalysisBySection.find((g) => g.id === sec.id);
            const parts: string[] = [];
            if (sec.insight) parts.push(`**AI Research Insight:**\n${sec.insight}`);
            if (gapEntry?.gap) parts.push(`**Gap Analysis:**\n${gapEntry.gap}`);
            if (parts.length === 0) return null;
            return `### ${sec.label}\n${parts.join("\n\n")}`;
          })
          .filter(Boolean)
          .join("\n\n");

        const synthesisPrompt = `You are a strategic facilitation expert. Synthesise the team's inputs into a sharp, concise vision for the following topic: "${topic}". Be specific and direct — no filler phrases.

## PRIMARY SOURCE — Team Inputs
${humanNotesBlock}

## SUPPLEMENTARY CONTEXT — AI Research (enrich only, never override)
${aiSupplementBlock || "(None)"}

---

Respond using EXACTLY these four ## headings. Each section must be SHORT — see limits below.

## Goal Statement
EXACTLY two sentences — no more. Sentence 1: describe what the team is trying to achieve and for whom. Sentence 2: describe what makes this approach distinctive. Bold ONLY 2–3 key noun phrases. Do not add any other sentences or context.

## Strategic Opportunity
EXACTLY 2 sentences. One striking fact or gap that makes this goal timely (sentence 1), and why now (sentence 2). Bold only the single most important number or phrase.

## Core Value
One bold headline (8 words or fewer). Then exactly 3 bullet points — each a single phrase under 10 words. No prose sentences.

## What Success Looks Like
Exactly 3 bullet points. Each must name one specific metric, outcome, or timeframe. Bold each metric or outcome only.

RULE: Bold sparingly — maximum 2–3 bolded items per section. No parentheticals. No filler sentences.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a strategic facilitation expert. Be specific, grounded, and inspiring. Prioritise the team's own language and thinking." },
            { role: "user", content: synthesisPrompt },
          ],
        });

        const content =
          typeof response.choices[0].message.content === "string"
            ? response.choices[0].message.content
            : "";

        await saveAiQuery(input.sessionId, "vision-synthesis", "Vision Synthesis", content);
        return { response: content };
      }),
  }),

  // ─── Opportunity Map ───────────────────────────────────────────────────────

  opportunity: router({
    list: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getOpportunityMapItems(input.sessionId);
      }),

    create: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          type: z.enum(["problem", "persona", "opportunity"]),
          title: z.string().min(1),
          description: z.string().optional(),
          posX: z.number().optional(),
          posY: z.number().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        return createOpportunityMapItem({
          sessionId: input.sessionId,
          type: input.type,
          title: input.title,
          description: input.description,
          posX: input.posX !== undefined ? String(input.posX) : "0",
          posY: input.posY !== undefined ? String(input.posY) : "0",
        });
      }),

    update: sessionProcedure
      .input(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          description: z.string().optional(),
          posX: z.number().optional(),
          posY: z.number().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const { id, posX, posY, ...rest } = input;
        const updateData: Record<string, unknown> = { ...rest };
        if (posX !== undefined) updateData.posX = String(posX);
        if (posY !== undefined) updateData.posY = String(posY);
        return updateOpportunityMapItem(
          id,
          updateData as Parameters<typeof updateOpportunityMapItem>[1],
        );
      }),

    delete: sessionProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await deleteOpportunityMapItem(input.id);
        return { success: true };
      }),
  }),

  // ─── Roadmap ───────────────────────────────────────────────────────────────

  roadmap: router({
    list: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getRoadmapItems(input.sessionId);
      }),

    create: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          title: z.string().min(1),
          description: z.string().optional(),
          effort: z.enum(["low", "medium", "high"]).default("medium"),
          impact: z.enum(["low", "medium", "high"]).default("medium"),
          tag: z.enum(["feature", "infra", "research", "gtm"]).default("feature"),
          rank: z.number().default(0),
        }),
      )
      .mutation(async ({ input }) => {
        return createRoadmapItem({
          sessionId: input.sessionId,
          title: input.title,
          description: input.description,
          effort: input.effort,
          impact: input.impact,
          tag: input.tag,
          rank: input.rank,
        });
      }),

    update: sessionProcedure
      .input(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          description: z.string().optional(),
          effort: z.enum(["low", "medium", "high"]).optional(),
          impact: z.enum(["low", "medium", "high"]).optional(),
          tag: z.enum(["feature", "infra", "research", "gtm"]).optional(),
          rank: z.number().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return updateRoadmapItem(id, data);
      }),

    delete: sessionProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await deleteRoadmapItem(input.id);
        return { success: true };
      }),
  }),

  // ─── AI Assistant ──────────────────────────────────────────────────────────

  ai: router({
    query: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          section: z.string(),
          query: z.string().min(1),
        }),
      )
      .mutation(async ({ input }) => {
        // For dynamic sessions, use the section's stored aiPrompt; fall back to legacy prompts
        const dbSections = await getSessionSections(input.sessionId);
        const dbSection = dbSections.find((s) => s.sectionId === input.section);
        const systemPrompt = dbSection?.aiPrompt
          ?? SECTION_PROMPTS[input.section]
          ?? "You are a workshop facilitation expert. Be concise, insightful, and actionable. Use 4 ## headings with 5 bullet points each, citing sources as ([Source](url)).";

        const response = await invokeLLM({
          messages: [
            { role: "system", content: systemPrompt + STRUCTURED_FORMAT_INSTRUCTION },
            { role: "user", content: input.query },
          ],
        });

        const content =
          typeof response.choices[0].message.content === "string"
            ? response.choices[0].message.content
            : "";

        await saveAiQuery(input.sessionId, input.section, input.query, content);
        return { response: content };
      }),

    getHistory: publicProcedure
      .input(z.object({ sessionId: z.number() }))
      .query(async ({ input }) => {
        return getAiQueries(input.sessionId);
      }),

    getSuggestions: sessionProcedure
      .input(z.object({ section: z.string() }))
      .query(({ input }) => {
        const suggestions: Record<string, string[]> = {
          "customer-painpoints": [
            "What are the biggest attribution challenges for brands without an MMM?",
            "How do marketers currently work around the lack of Marketing Mix Modelling?",
            "What does poor marketing measurement cost a mid-market brand annually?",
          ],
          "target-audience": [
            "What does a typical performance marketer's measurement workflow look like?",
            "Who is the economic buyer vs. the daily user of a marketing analytics tool?",
            "What tech stack does a mid-market DTC brand typically use for analytics?",
          ],
          "value-and-impact": [
            "What ROI metrics do CMOs use to justify analytics tool investments?",
            "How much media budget waste does poor attribution typically cause?",
            "What is the cost of a traditional MMM engagement vs. a SaaS alternative?",
          ],
          differentiation: [
            "What are the key weaknesses of Northbeam, Triple Whale, and Rockerbox?",
            "What positioning angles work for AI-native data science teams entering this market?",
            "What does causal inference offer over correlation-based attribution?",
          ],
          "mvp-focus": [
            "What is the minimum viable feature set for a marketing effectiveness MVP?",
            "What should we explicitly exclude from the first build to stay focused?",
            "What does the core value loop look like for a marketing analytics product?",
          ],
          "data-inputs": [
            "Which ad platform integrations are table stakes vs. nice-to-have for an MVP?",
            "What are the most common data quality issues in marketing data pipelines?",
            "How much historical data is needed for meaningful attribution analysis?",
          ],
          "critical-outputs": [
            "What does the ideal marketing analytics dashboard look like for a CMO?",
            "What outputs drive the most immediate value for a performance marketer?",
            "What does a weekly budget reallocation recommendation look like in practice?",
          ],
        };
        return suggestions[input.section] ?? [];
      }),

    /**
     * Moderator can update the saved AI insight response for a section.
     * Used when the moderator edits the AI insight or gap analysis panel.
     * The edited text is saved back to the most recent ai_queries row for that section.
     */
    updateInsight: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          section: z.string(),
          response: z.string().min(1),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const session = await getSessionById(input.sessionId);
        assertIsModerator(session, ctx);
        // Find the latest AI query row for this section
        const row = await getLatestAiQueryBySection(input.sessionId, input.section);
        if (row) {
          await updateAiQueryResponse(row.id, input.response);
        } else {
          // No existing row — save as a new one with a placeholder query
          await saveAiQuery(input.sessionId, input.section, "[moderator edit]", input.response);
        }
        return { success: true };
      }),
  }),

  // ─── Execution Synthesis ───────────────────────────────────────────────────────────────────────────

  execution: router({
    /**
     * Synthesise the 3 execution sections into a structured execution roadmap.
     * Reads all sticky notes from mvp-focus, data-inputs, critical-outputs as primary source.
     * Accepts optional moderator-edited AI insight overrides.
     * Produces: Scope, Key Elements, Execution Stages, Guardrails & Risks.
     */
    synthesise: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          editedInsights: z.record(z.string(), z.string()).optional(),
          editedVisionStatement: z.string().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const allDbSections = await getSessionSections(input.sessionId);
        const session = await getSessionById(input.sessionId);
        const topic = session?.topic ?? "the project";

        const actionSections = allDbSections.length > 0
          ? allDbSections.filter((s) => s.phase === "action")
          : [
              { sectionId: "mvp-focus", label: "MVP Focus" },
              { sectionId: "data-inputs", label: "Data Sources & Inputs" },
              { sectionId: "critical-outputs", label: "Critical Outputs" },
            ];

        const ACTION_SECTIONS = actionSections.map((s) => ({
          id: "sectionId" in s ? s.sectionId : (s as { sectionId: string }).sectionId,
          label: s.label,
        }));

        const notesBySection = await Promise.all(
          ACTION_SECTIONS.map(async (sec) => {
            const notes = await getStickyNotesBySection(input.sessionId, sec.id);
            return { ...sec, notes };
          }),
        );

        const aiInsightsBySection = await Promise.all(
          ACTION_SECTIONS.map(async (sec) => {
            if (input.editedInsights?.[sec.id]) {
              return { ...sec, insight: input.editedInsights[sec.id] };
            }
            const row = await getLatestAiQueryBySection(input.sessionId, sec.id);
            return { ...sec, insight: row?.response ?? null };
          }),
        );

        const humanNotesBlock = notesBySection
          .map((sec) => {
            if (sec.notes.length === 0) return `### ${sec.label}\n(No notes submitted)`;
            const noteLines = sec.notes.map((n) => `  - ${n.content}`).join("\n");
            return `### ${sec.label}\n${noteLines}`;
          })
          .join("\n\n");

        const aiSupplementBlock = aiInsightsBySection
          .map((sec) => { if (!sec.insight) return null; return `### ${sec.label}\n${sec.insight}`; })
          .filter(Boolean)
          .join("\n\n");

        const visionContext = input.editedVisionStatement
          ? `\n\n## VISION CONTEXT\nThe team has agreed on this goal/vision:\n${input.editedVisionStatement}`
          : "";

        const synthesisPrompt = `You are a strategic facilitation expert helping a team plan the execution of: "${topic}".

Your task is to synthesise the team's Action session inputs into a structured, actionable roadmap.${visionContext}

---

## PRIMARY SOURCE — Team Inputs (use these as the foundation)

${humanNotesBlock}

---

## SUPPLEMENTARY CONTEXT — AI Research (use to enrich, not override)

${aiSupplementBlock || "(No AI insights were generated for this session.)"}

---

## SYNTHESIS INSTRUCTIONS

Produce a scannable action roadmap for a team reviewing it live. EXACTLY these ## headings, nothing else:

## Scope
4 bullets: 2 "will do" (grounded in team notes) + 2 "will NOT do". Max 10 words each.

## Key Elements
5 one-line actions or components the team must deliver. Label each with a relevant tag in brackets.

## Execution Stages
3 phases. For each: name, timeframe, and exactly 3 deliverables. Use ### sub-headings for each stage.

## Guardrails
3 bullets. Hard constraints only — things that must NOT happen.

## Risks & Mitigations
3 bullets. Format each as: "Risk — Mitigation". Max 15 words total per bullet.

RULE: Total response must be readable in under 90 seconds. No filler sentences.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a strategic facilitation expert. Be specific, actionable, and grounded in the team's own language." },
            { role: "user", content: synthesisPrompt },
          ],
        });

        const content =
          typeof response.choices[0].message.content === "string"
            ? response.choices[0].message.content
            : "";

        await saveAiQuery(input.sessionId, "execution-synthesis", "Execution Synthesis", content);
        return { response: content };
      }),

    /**
     * Generate the Final Report combining vision statement + execution roadmap.
     * Reads the saved vision synthesis and execution synthesis from ai_queries.
     * Accepts optional moderator-edited overrides for both.
     */
    generateFinalReport: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          editedVisionStatement: z.string().optional(),
          editedExecutionRoadmap: z.string().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        // Load session metadata
        const session = await getSessionById(input.sessionId);
        const participants = await getSessionParticipants(input.sessionId);
        const allNotes = await getAllStickyNotes(input.sessionId);

        // Get vision and execution synthesis (moderator edits take priority)
        const visionRow = await getLatestAiQueryBySection(input.sessionId, "vision-synthesis");
        const executionRow = await getLatestAiQueryBySection(input.sessionId, "execution-synthesis");

        const visionText = input.editedVisionStatement ?? visionRow?.response ?? "(Vision not yet synthesised)";
        const executionText = input.editedExecutionRoadmap ?? executionRow?.response ?? "(Execution roadmap not yet synthesised)";

        const totalNotes = allNotes.length;
        const participantNames = participants.map((p) => p.participant?.guestName ?? p.user?.name ?? "Participant").join(", ");

        const reportPrompt = `You are a session facilitator producing a final workshop report for a data science team.

The team ran a 60-minute product vision workshop for a marketing effectiveness product (without Marketing Mix Modelling).

## Session Details
- Session title: ${session?.title ?? "Marketing Vision Board"}
- Participants: ${participantNames || "Team members"}
- Total sticky notes submitted: ${totalNotes}

## Vision Statement (from Discovery phase)
${visionText}

## Execution Roadmap (from Execution phase)
${executionText}

---

Produce a crisp Final Report. EXACTLY these ## headings:

## Session Overview
1 sentence: team size, session topic, total inputs. Then 1 sentence on overall direction.

## Vision Statement
Reproduce verbatim — no changes.

## Execution Roadmap Summary
2 sentences: what gets built first, and the top risk to manage.

## Key Decisions
3 bullets. Each one: a decision made, in under 12 words.

## Next Steps
3 bullets. Each one: owner (if known), action, and timeframe. Max 15 words each.

RULE: Short, professional, scannable. No padding. Total length under 250 words.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a professional workshop facilitator producing a final report. Be concise, specific, and actionable." },
            { role: "user", content: reportPrompt },
          ],
        });

        const content =
          typeof response.choices[0].message.content === "string"
            ? response.choices[0].message.content
            : "";

        await saveAiQuery(input.sessionId, "final-report", "Final Report", content);
        return { response: content };
      }),

    /**
     * Generate structured slide deck content from the final report.
     * Returns a JSON array of slide objects with title, content, and layout hints.
     */
    generateSlides: sessionProcedure
      .input(
        z.object({
          sessionId: z.number(),
          finalReportText: z.string(),
          visionText: z.string().optional(),
          executionText: z.string().optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const slidesPrompt = `Convert this product vision workshop output into a slide deck.

${input.visionText ? `VISION STATEMENT:\n${input.visionText}\n` : ""}
${input.executionText ? `EXECUTION ROADMAP:\n${input.executionText}\n` : ""}
FINAL REPORT:
${input.finalReportText}

Return a JSON array of exactly 10 slide objects. Each object must have:
- "title": string
- "subtitle": string or null
- "layout": one of "title" | "bullets" | "two-column" | "quote"
- "content": for "title" layout use "", for "quote" layout use the quote text string, for "bullets" use a string with one bullet per line prefixed "- ", for "two-column" use {"left": "- bullet\n- bullet", "right": "- bullet\n- bullet"}
- "notes": string or null

Slide order:
1. layout "title" — workshop title as title, session subtitle
2. layout "quote" — the core vision statement verbatim as the quote
3. layout "bullets" — Strategic Opportunity: why now, 3-4 bullets
4. layout "bullets" — Value Proposition: core benefits, 3-4 bullets
5. layout "two-column" — Product Scope: left = "Will Do" (3 items), right = "Will Not Do" (3 items)
6. layout "bullets" — Key Capabilities: 4-5 capabilities with [tag] prefix
7. layout "bullets" — Execution Roadmap: 3 phases, each as "Phase name (timeframe): deliverable"
8. layout "two-column" — left = Guardrails (3 bullets), right = Risks & Mitigations (3 bullets)
9. layout "bullets" — Next Steps: 3-5 immediate actions with owner if known
10. layout "quote" — closing key takeaway as a short inspiring quote

Rules: max 5 bullets per slide; keep bullet text under 12 words each; subtitle is optional.
Return ONLY the JSON array — no markdown fences, no explanation.`;

        const response = await invokeLLM({
          messages: [
            { role: "system", content: "You are a presentation strategist. Return only valid JSON — no markdown fences, no explanation." },
            { role: "user", content: slidesPrompt },
          ],
        });

        const raw =
          typeof response.choices[0].message.content === "string"
            ? response.choices[0].message.content
                .replace(/^```(?:json)?\s*/i, "")
                .replace(/\s*```\s*$/, "")
                .trim()
            : "[]";

        let slides: unknown[] = [];
        try {
          const parsed = JSON.parse(raw) as unknown;
          slides = Array.isArray(parsed) ? parsed : ((parsed as { slides?: unknown[] }).slides ?? []);
        } catch {
          slides = [];
        }

        if (slides.length === 0) {
          throw new Error("Slide generation returned no slides — please try again");
        }

        const { buildNotebookHtml } = await import("./slideBuilder.js");
        const html = buildNotebookHtml(slides as Parameters<typeof buildNotebookHtml>[0], input.finalReportText.slice(0, 60));

        await saveAiQuery(input.sessionId, "slide-deck", "Slide Deck", html);
        return { html };
      }),
  }),
});

export type AppRouter = typeof appRouter;

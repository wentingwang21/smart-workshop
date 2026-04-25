// ─── Section types ────────────────────────────────────────────────────────────

// Hardcoded section (legacy marketing sessions)
export interface SectionDef {
  id: string;
  sectionId?: string; // alias — dynamic sections use sectionId
  label: string;
  shortLabel: string;
  minutes: number;
  question: string;
  tagline: string;
  examples?: string[];
  aiSeedQuestion?: string;
  phase: string;
  phaseLabel?: string;
  rank?: number;
}

// Dynamic section from DB (new sessions)
export interface DynamicSection {
  id: number;            // DB primary key
  sessionId: number;
  sectionId: string;     // slug used as key throughout app
  phase: string;         // context | vision | action
  phaseLabel: string;
  label: string;
  shortLabel: string;
  question: string;
  tagline: string | null;
  minutes: number;
  rank: number;
  aiPrompt: string | null;
  aiSeedQuestion: string | null;
}

// Union type used across the app
export type AnySection = SectionDef | DynamicSection;

// Normalised view used by SessionPage
export interface NormalisedSection {
  dbId?: number;          // set for dynamic sections, used for edits
  sectionId: string;      // the slug key (e.g. "pain-points")
  phase: string;
  phaseLabel: string;
  label: string;
  shortLabel: string;
  question: string;
  tagline: string;
  minutes: number;
  rank: number;
  aiSeedQuestion: string;
  examples?: string[];
}

export function normaliseSection(s: AnySection): NormalisedSection {
  if ("sectionId" in s && typeof (s as DynamicSection).sessionId === "number") {
    const d = s as DynamicSection;
    return {
      dbId: d.id,
      sectionId: d.sectionId,
      phase: d.phase,
      phaseLabel: d.phaseLabel,
      label: d.label,
      shortLabel: d.shortLabel,
      question: d.question,
      tagline: d.tagline ?? "",
      minutes: d.minutes,
      rank: d.rank,
      aiSeedQuestion: d.aiSeedQuestion ?? "",
    };
  }
  const legacy = s as SectionDef;
  return {
    sectionId: legacy.sectionId ?? legacy.id,
    phase: legacy.phase,
    phaseLabel: legacy.phaseLabel ?? (legacy.phase === "context" ? "Context" : legacy.phase === "vision" ? "Vision" : legacy.phase === "action" ? "Action" : legacy.phase === "discovery" ? "Context" : "Action"),
    label: legacy.label,
    shortLabel: legacy.shortLabel,
    question: legacy.question,
    tagline: legacy.tagline ?? "",
    minutes: legacy.minutes,
    rank: legacy.rank ?? 0,
    aiSeedQuestion: legacy.aiSeedQuestion ?? "",
    examples: legacy.examples,
  };
}

// ─── Legacy hardcoded sections (marketing effectiveness) ─────────────────────

export const SECTIONS: SectionDef[] = [
  {
    id: "customer-painpoints",
    label: "Customer Pain Points",
    shortLabel: "Pain Points",
    minutes: 10,
    phase: "context",
    phaseLabel: "Context",
    rank: 0,
    question: "What are the real frustrations marketers face when trying to measure and prove the effectiveness of their campaigns?",
    tagline: "Think beyond surface-level complaints. What keeps a CMO or performance marketer up at night? Where does the current measurement process break down, waste time, or lead to bad decisions?",
    examples: [
      "Can't attribute revenue to specific campaigns without a full MMM — so budget decisions are based on gut feel",
      "Last-click attribution over-credits paid search and under-credits brand and upper-funnel activity",
      "Weeks of manual data wrangling before any insight can be produced",
      "No single source of truth — GA4, Meta Ads Manager, and CRM all tell a different story",
    ],
    aiSeedQuestion: "What are the most common and painful measurement challenges for marketing teams trying to prove campaign effectiveness without a full Marketing Mix Model?",
  },
  {
    id: "target-audience",
    label: "Target Audience",
    shortLabel: "Audience",
    minutes: 8,
    phase: "context",
    phaseLabel: "Context",
    rank: 1,
    question: "Who exactly are we building this for — and what does their world look like?",
    tagline: "Be specific. A 'marketer' is too broad. Who is the primary user, who is the economic buyer, and who is the internal champion?",
    examples: [
      "Head of Performance Marketing at a mid-market DTC brand (£20–200M revenue) — owns paid media budget, reports to CMO",
      "Marketing Data Analyst at an agency — builds dashboards for 5+ clients, drowning in ad-hoc requests",
      "CMO at a B2B SaaS company — needs to justify marketing spend to the CFO every quarter",
    ],
    aiSeedQuestion: "Who are the primary buyer and user personas for a marketing effectiveness analytics product targeting companies without a Marketing Mix Model?",
  },
  {
    id: "differentiation",
    label: "Competitive Landscape",
    shortLabel: "Competition",
    minutes: 8,
    phase: "context",
    phaseLabel: "Context",
    rank: 2,
    question: "How can we be genuinely different from existing solutions — and what makes that difference defensible?",
    tagline: "Map the competitive landscape honestly. What do existing tools do well — and where do they fall short?",
    examples: [
      "Existing tools are channel-specific or require massive data volumes — we work with sparse, messy, real-world data",
      "Most solutions are black-box — we offer transparent, explainable models that build trust with sceptical CFOs",
      "We combine causal inference with media data — not just correlation-based attribution",
    ],
    aiSeedQuestion: "What are the main competitors in the marketing effectiveness and attribution space? What are their key weaknesses and what gaps exist for a new AI-native entrant?",
  },
  {
    id: "value-and-impact",
    label: "Value & Impact",
    shortLabel: "Value",
    minutes: 8,
    phase: "vision",
    phaseLabel: "Vision",
    rank: 3,
    question: "What measurable value and business impact can this product deliver — and how would a customer articulate that to their CFO?",
    tagline: "Think in outcomes, not features. What decisions does this product make better, faster, or cheaper?",
    examples: [
      "Reduce time-to-insight from 3 weeks to 3 hours — freeing analyst time for strategic work",
      "Increase media efficiency by 15–25% by reallocating budget from under-performing channels",
      "Replace a £200K annual MMM engagement with a continuous, self-serve alternative",
    ],
    aiSeedQuestion: "What is the measurable business impact and ROI that a marketing effectiveness data product can deliver to a mid-market brand or agency?",
  },
  {
    id: "mvp-focus",
    label: "MVP Scope",
    shortLabel: "MVP",
    minutes: 10,
    phase: "action",
    phaseLabel: "Action",
    rank: 4,
    question: "What should we focus on building first — and what are we deliberately leaving out of the MVP?",
    tagline: "Ruthless prioritisation. What is the smallest, most valuable version of this product that a customer would pay for and tell a colleague about?",
    examples: [
      "Core loop: ingest media spend + conversion data → run lightweight attribution model → surface channel efficiency scores",
      "Must-have v1: unified data connector (Meta, Google, GA4), automated weekly report, budget reallocation recommendation",
      "Deliberately out of scope for MVP: TV/offline channels, full MMM, custom model training",
    ],
    aiSeedQuestion: "What should be included in an MVP for a marketing effectiveness data product? What are the essential features, and what should be explicitly out of scope?",
  },
  {
    id: "data-inputs",
    label: "Data & Infrastructure",
    shortLabel: "Data",
    minutes: 8,
    phase: "action",
    phaseLabel: "Action",
    rank: 5,
    question: "What data sources and inputs does this product need to ingest, connect, and process to deliver value?",
    tagline: "Think about what data the product needs to function — both the ideal state and the messy reality of what customers actually have.",
    examples: [
      "Paid media spend & impressions: Meta Ads, Google Ads, TikTok, LinkedIn",
      "Web analytics: GA4, Adobe Analytics — sessions, conversions, revenue by channel",
      "CRM / revenue data: Salesforce, HubSpot — pipeline, closed-won, LTV",
    ],
    aiSeedQuestion: "What are the essential data sources and inputs required for a marketing effectiveness analytics product?",
  },
  {
    id: "critical-outputs",
    label: "Key Deliverables",
    shortLabel: "Outputs",
    minutes: 8,
    phase: "action",
    phaseLabel: "Action",
    rank: 6,
    question: "What are the critical outputs, insights, and actions this product must surface — and in what format?",
    tagline: "What does the customer actually see, read, and act on? Think about the specific reports, scores, recommendations, and alerts that make this product indispensable.",
    examples: [
      "Channel contribution scores: % of conversions attributable to each channel",
      "Weekly reallocation recommendation: 'shift £X from channel A to channel B'",
      "Executive summary report: one-page PDF/slide deck for CMO/CFO — auto-generated weekly",
    ],
    aiSeedQuestion: "What are the most valuable outputs, reports, and recommendations that a marketing effectiveness data product should surface?",
  },
];

// ─── Derived constants ────────────────────────────────────────────────────────

export type SectionId = (typeof SECTIONS)[number]["id"];

export const TOTAL_MINUTES = SECTIONS.reduce((sum, s) => sum + s.minutes, 0);

// Index after which the Vision Synthesis panel appears (after the last vision-phase section)
export const VISION_SYNTHESIS_AFTER_INDEX = SECTIONS.filter(
  (s) => s.phase === "context" || s.phase === "vision",
).length - 1;

// ─── Goal type presets ────────────────────────────────────────────────────────

export const GOAL_TYPES = [
  { id: "product-strategy", label: "Product / Feature Strategy", description: "Define vision and build roadmap for a product or feature" },
  { id: "project-planning", label: "Project Planning", description: "Agree scope, milestones, and owners for a project" },
  { id: "team-decision", label: "Team Decision", description: "Align a group on a shared choice — activity, vendor, or approach" },
  { id: "retrospective", label: "Retrospective", description: "Review what happened and agree on improvements going forward" },
  { id: "brainstorm", label: "Brainstorm", description: "Generate and prioritise ideas around a theme" },
  { id: "custom", label: "Custom", description: "Free-text description — AI figures out the right structure" },
] as const;

export type GoalTypeId = (typeof GOAL_TYPES)[number]["id"];

// ─── Note colours ─────────────────────────────────────────────────────────────

export const NOTE_COLORS = [
  { id: "amber", label: "Amber", bg: "bg-amber-400/90", text: "text-amber-950", border: "border-amber-500/50", hex: "#f59e0b" },
  { id: "sky", label: "Sky", bg: "bg-sky-400/90", text: "text-sky-950", border: "border-sky-500/50", hex: "#0ea5e9" },
  { id: "emerald", label: "Emerald", bg: "bg-emerald-400/90", text: "text-emerald-950", border: "border-emerald-500/50", hex: "#10b981" },
  { id: "violet", label: "Violet", bg: "bg-violet-400/90", text: "text-violet-950", border: "border-violet-500/50", hex: "#8b5cf6" },
  { id: "rose", label: "Rose", bg: "bg-rose-400/90", text: "text-rose-950", border: "border-rose-500/50", hex: "#f43f5e" },
  { id: "slate", label: "Slate", bg: "bg-slate-300/90", text: "text-slate-900", border: "border-slate-400/50", hex: "#94a3b8" },
] as const;

export type NoteColor = (typeof NOTE_COLORS)[number]["id"];

export function getNoteColorClasses(colorId: string) {
  return NOTE_COLORS.find((c) => c.id === colorId) ?? NOTE_COLORS[0];
}

// ─── Utils ────────────────────────────────────────────────────────────────────

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function getSectionTimeOffset(sectionId: string, sections: NormalisedSection[] = []): number {
  const list = sections.length > 0 ? sections : SECTIONS.map(normaliseSection);
  let offset = 0;
  for (const s of list) {
    if (s.sectionId === sectionId) return offset;
    offset += s.minutes * 60;
  }
  return 0;
}

export function getSectionById(id: string, sections: NormalisedSection[] = []): NormalisedSection | undefined {
  const list = sections.length > 0 ? sections : SECTIONS.map(normaliseSection);
  return list.find((s) => s.sectionId === id);
}

export function getSectionIndex(id: string, sections: NormalisedSection[] = []): number {
  const list = sections.length > 0 ? sections : SECTIONS.map(normaliseSection);
  return list.findIndex((s) => s.sectionId === id);
}

export function getTotalMinutes(sections: NormalisedSection[] = []): number {
  if (sections.length > 0) return sections.reduce((sum, s) => sum + s.minutes, 0);
  return TOTAL_MINUTES;
}

export function getVisionSynthesisAfterIndex(sections: NormalisedSection[] = []): number {
  if (sections.length === 0) return VISION_SYNTHESIS_AFTER_INDEX;
  const lastVisionIdx = sections.reduce((last, s, i) =>
    (s.phase === "context" || s.phase === "vision") ? i : last, -1);
  return lastVisionIdx;
}

import { useParams, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { SECTIONS, getSectionById } from "@/lib/session";
import { Streamdown } from "streamdown";
import { useState } from "react";
import { toast } from "sonner";
import {
  Sparkles,
  ArrowLeft,
  Copy,
  Printer,
  CheckCircle2,
  Zap,
  Target,
  Users,
  TrendingUp,
  Layers,
  Database,
  BarChart3,
  StickyNote,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const SECTION_ICONS: Record<string, React.ReactNode> = {
  "customer-painpoints": <Zap className="w-4 h-4" />,
  "target-audience": <Users className="w-4 h-4" />,
  "value-and-impact": <TrendingUp className="w-4 h-4" />,
  "differentiation": <Target className="w-4 h-4" />,
  "mvp-focus": <Layers className="w-4 h-4" />,
  "data-inputs": <Database className="w-4 h-4" />,
  "critical-outputs": <BarChart3 className="w-4 h-4" />,
};

export default function SummaryPage() {
  const { sessionId: sessionIdStr } = useParams<{ sessionId: string }>();
  const sessionId = parseInt(sessionIdStr ?? "0");
  const [, navigate] = useLocation();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(SECTIONS.map((s) => s.id)),
  );
  const [visionStatement, setVisionStatement] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [mvpRoadmap, setMvpRoadmap] = useState<string | null>(null);
  const [mvpLoading, setMvpLoading] = useState(false);

  const { data: summary, isLoading } = trpc.session.getSummary.useQuery(
    { sessionId },
    { enabled: !!sessionId },
  );

  const aiQuery = trpc.ai.query.useMutation();

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const generateVision = () => {
    if (!summary) return;
    setVisionLoading(true);
    const discoveryNotes = summary.notes
      .filter((n) =>
        ["customer-painpoints", "target-audience", "value-and-impact", "differentiation"].includes(
          n.section,
        ),
      )
      .map((n) => `[${getSectionById(n.section)?.label ?? n.section}] ${n.content}`)
      .join("\n");

    aiQuery.mutate(
      {
        sessionId,
        section: "vision-synthesis",
        query: `Based on the following session notes from our discovery phase, synthesise a compelling product vision statement for a marketing effectiveness data product (without MMM).\n\nSession notes:\n${discoveryNotes || "No notes captured yet."}\n\nPlease:\n1. Write a Geoffrey Moore format vision statement: "For [target customer] who [has this problem], our product is a [category] that [key benefit]. Unlike [alternative], our product [key differentiator]."\n2. Follow with 2–3 sentences on the strategic opportunity.\n3. Then list 3–5 key product principles that should guide the build.\n\nKeep it sharp, specific, and inspiring.`,
      },
      {
        onSuccess: (data) => {
          setVisionStatement(data.response);
          setVisionLoading(false);
        },
        onError: () => {
          setVisionLoading(false);
          toast.error("Vision synthesis failed");
        },
      },
    );
  };

  const generateRoadmap = () => {
    if (!summary) return;
    setMvpLoading(true);
    const executionNotes = summary.notes
      .filter((n) => ["mvp-focus", "data-inputs", "critical-outputs"].includes(n.section))
      .map((n) => `[${getSectionById(n.section)?.label ?? n.section}] ${n.content}`)
      .join("\n");

    aiQuery.mutate(
      {
        sessionId,
        section: "mvp-focus",
        query: `Based on the following session notes from our execution planning phase, create a clear MVP roadmap for a marketing effectiveness data product.\n\nSession notes:\n${executionNotes || "No notes captured yet."}\n\nPlease structure the output as:\n1. **MVP Scope** — 2–3 sentences defining what we are building and for whom\n2. **Phase 1 Build (Weeks 1–8)** — table with: Feature | Priority | Effort | Why it matters\n3. **Phase 2 Build (Weeks 9–16)** — next layer of features to add post-MVP\n4. **Explicitly Out of Scope** — what we are deliberately not building in v1\n5. **Success Metrics** — how we will know the MVP is working\n\nBe specific and actionable. Use the session notes as the primary source.`,
      },
      {
        onSuccess: (data) => {
          setMvpRoadmap(data.response);
          setMvpLoading(false);
        },
        onError: () => {
          setMvpLoading(false);
          toast.error("Roadmap generation failed");
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!summary?.session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <p className="text-muted-foreground">Session not found.</p>
          <Button onClick={() => navigate("/")}>Go Home</Button>
        </div>
      </div>
    );
  }

  const { session, notes } = summary;
  const pinnedNotes = notes.filter((n) => n.isPinned);
  const notesBySection = SECTIONS.map((section) => ({
    section,
    notes: notes.filter((n) => n.section === section.id),
  }));

  const discoveryCount = notes.filter((n) =>
    ["customer-painpoints", "target-audience", "value-and-impact", "differentiation"].includes(
      n.section,
    ),
  ).length;
  const executionCount = notes.filter((n) =>
    ["mvp-focus", "data-inputs", "critical-outputs"].includes(n.section),
  ).length;

  return (
    <div className="min-h-screen bg-background print:bg-white">
      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-card/80 backdrop-blur-sm print:hidden">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/session/${sessionId}`)}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to session
            </button>
            <div className="w-px h-4 bg-border/60" />
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
                <Sparkles className="w-3 h-3 text-primary" />
              </div>
              <span className="text-sm font-semibold text-foreground">{session.title}</span>
              <span className="font-mono text-xs text-muted-foreground">{session.code}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                toast.success("Link copied!");
              }}
              className="border-border/60 text-muted-foreground hover:text-foreground h-8 text-xs"
            >
              <Copy className="w-3.5 h-3.5 mr-1.5" />
              Copy link
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="border-border/60 text-muted-foreground hover:text-foreground h-8 text-xs"
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              Export PDF
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-10">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Session Summary
          </div>
          <h1 className="font-serif text-4xl font-bold text-foreground">{session.title}</h1>
          <p className="text-muted-foreground text-sm">
            {notes.length} notes across {SECTIONS.length} sections ·{" "}
            {pinnedNotes.length} pinned highlights
          </p>
        </div>

        {/* ── Vision Statement ── */}
        <section className="rounded-2xl border border-primary/30 bg-primary/5 overflow-hidden">
          <div className="px-6 py-5 border-b border-primary/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-foreground">
                  Product Vision Statement
                </h2>
                <p className="text-xs text-muted-foreground">
                  AI-synthesised from your Discovery phase notes
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={generateVision}
              disabled={visionLoading || discoveryCount === 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90 h-8 text-xs"
            >
              {visionLoading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin mr-1.5" />
                  Synthesising…
                </>
              ) : visionStatement ? (
                <>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  Regenerate
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  Generate Vision
                </>
              )}
            </Button>
          </div>
          <div className="p-6">
            {visionStatement ? (
              <div className="prose prose-invert prose-sm max-w-none [&_strong]:text-primary [&_h2]:font-serif [&_h3]:font-serif [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground">
                <Streamdown>{visionStatement}</Streamdown>
              </div>
            ) : (
              <div className="text-center py-8 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {discoveryCount === 0
                    ? "Add notes to the first four sections (Pain Points, Audience, Value, Differentiation) to generate a vision statement."
                    : `${discoveryCount} discovery notes ready. Click "Generate Vision" to synthesise your product vision statement.`}
                </p>
                {discoveryCount > 0 && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-primary/60">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {discoveryCount} notes from discovery phase
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ── MVP Roadmap ── */}
        <section className="rounded-2xl border border-sky-500/30 bg-sky-500/5 overflow-hidden">
          <div className="px-6 py-5 border-b border-sky-500/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center">
                <Layers className="w-4 h-4 text-sky-400" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-foreground">
                  MVP Build Roadmap
                </h2>
                <p className="text-xs text-muted-foreground">
                  AI-generated from your Execution planning notes
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={generateRoadmap}
              disabled={mvpLoading || executionCount === 0}
              className="bg-sky-600 text-white hover:bg-sky-600/90 h-8 text-xs"
            >
              {mvpLoading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin mr-1.5" />
                  Generating…
                </>
              ) : mvpRoadmap ? (
                <>
                  <Layers className="w-3.5 h-3.5 mr-1.5" />
                  Regenerate
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5 mr-1.5" />
                  Generate Roadmap
                </>
              )}
            </Button>
          </div>
          <div className="p-6">
            {mvpRoadmap ? (
              <div className="prose prose-invert prose-sm max-w-none [&_strong]:text-sky-400 [&_h2]:font-serif [&_h3]:font-serif [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground [&_table]:w-full [&_th]:text-left [&_th]:text-xs [&_th]:text-muted-foreground [&_th]:font-medium [&_th]:pb-2 [&_td]:text-sm [&_td]:py-2 [&_td]:border-b [&_td]:border-border/30">
                <Streamdown>{mvpRoadmap}</Streamdown>
              </div>
            ) : (
              <div className="text-center py-8 space-y-3">
                <p className="text-sm text-muted-foreground">
                  {executionCount === 0
                    ? "Add notes to the last three sections (MVP Focus, Data Inputs, Critical Outputs) to generate a roadmap."
                    : `${executionCount} execution notes ready. Click "Generate Roadmap" to build your MVP plan.`}
                </p>
                {executionCount > 0 && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-sky-400/60">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {executionCount} notes from execution phase
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ── Pinned Highlights ── */}
        {pinnedNotes.length > 0 && (
          <section>
            <h2 className="font-serif text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Pinned Highlights
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {pinnedNotes.map((note) => (
                <div
                  key={note.id}
                  className="p-4 rounded-xl border border-primary/30 bg-primary/5"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-medium text-primary/70 uppercase tracking-wider">
                      {getSectionById(note.section)?.label ?? note.section}
                    </span>
                    {note.authorName && (
                      <span className="text-[10px] text-muted-foreground/50">
                        · {note.authorName}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">{note.content}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── All Section Notes ── */}
        <section>
          <h2 className="font-serif text-xl font-semibold text-foreground mb-6 flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-muted-foreground" />
            All Session Notes
          </h2>

          {/* Discovery phase */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400/70">
                Discovery Phase
              </span>
              <div className="flex-1 h-px bg-amber-500/20" />
            </div>
            <div className="space-y-3">
              {notesBySection
                .filter((s) => s.section.phase === "discovery")
                .map(({ section, notes: sNotes }) => (
                  <div
                    key={section.id}
                    className="rounded-xl border border-border/40 overflow-hidden"
                  >
                    <button
                      onClick={() => toggleSection(section.id)}
                      className="w-full flex items-center justify-between px-5 py-3.5 bg-card/50 hover:bg-card/80 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                          {SECTION_ICONS[section.id]}
                        </div>
                        <div className="text-left">
                          <p className="text-sm font-medium text-foreground">{section.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {sNotes.length} note{sNotes.length !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                      {expandedSections.has(section.id) ? (
                        <ChevronUp className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      )}
                    </button>
                    {expandedSections.has(section.id) && (
                      <div className="px-5 py-4 border-t border-border/30">
                        {sNotes.length === 0 ? (
                          <p className="text-xs text-muted-foreground/50 italic">
                            No notes captured for this section.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {sNotes.map((note) => (
                              <div
                                key={note.id}
                                className={`p-3 rounded-xl text-xs leading-relaxed ${
                                  note.isPinned
                                    ? "border border-primary/30 bg-primary/5 text-foreground"
                                    : "border border-border/30 bg-muted/20 text-muted-foreground"
                                }`}
                              >
                                {note.isPinned && (
                                  <span className="text-[10px] text-primary font-medium block mb-1">
                                    ★ Pinned
                                  </span>
                                )}
                                {note.content}
                                {note.authorName && (
                                  <span className="block mt-1 text-[10px] text-muted-foreground/40">
                                    — {note.authorName}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>

          {/* Execution phase */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-sky-400/70">
                Execution Phase
              </span>
              <div className="flex-1 h-px bg-sky-500/20" />
            </div>
            <div className="space-y-3">
              {notesBySection
                .filter((s) => s.section.phase === "execution")
                .map(({ section, notes: sNotes }) => (
                  <div
                    key={section.id}
                    className="rounded-xl border border-border/40 overflow-hidden"
                  >
                    <button
                      onClick={() => toggleSection(section.id)}
                      className="w-full flex items-center justify-between px-5 py-3.5 bg-card/50 hover:bg-card/80 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                          {SECTION_ICONS[section.id]}
                        </div>
                        <div className="text-left">
                          <p className="text-sm font-medium text-foreground">{section.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {sNotes.length} note{sNotes.length !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                      {expandedSections.has(section.id) ? (
                        <ChevronUp className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      )}
                    </button>
                    {expandedSections.has(section.id) && (
                      <div className="px-5 py-4 border-t border-border/30">
                        {sNotes.length === 0 ? (
                          <p className="text-xs text-muted-foreground/50 italic">
                            No notes captured for this section.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {sNotes.map((note) => (
                              <div
                                key={note.id}
                                className={`p-3 rounded-xl text-xs leading-relaxed ${
                                  note.isPinned
                                    ? "border border-primary/30 bg-primary/5 text-foreground"
                                    : "border border-border/30 bg-muted/20 text-muted-foreground"
                                }`}
                              >
                                {note.isPinned && (
                                  <span className="text-[10px] text-primary font-medium block mb-1">
                                    ★ Pinned
                                  </span>
                                )}
                                {note.content}
                                {note.authorName && (
                                  <span className="block mt-1 text-[10px] text-muted-foreground/40">
                                    — {note.authorName}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* Footer */}
        <div className="text-center py-6 border-t border-border/30">
          <p className="text-xs text-muted-foreground/50">
            VisionBoard · Marketing Effectiveness Workshop ·{" "}
            {new Date().toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef, type ReactNode } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  type NormalisedSection,
  normaliseSection,
  formatTime,
  getSectionById,
  getSectionIndex,
  getSectionTimeOffset,
  getTotalMinutes,
  getVisionSynthesisAfterIndex,
} from "@/lib/session";
import StickyBoard from "@/components/StickyBoard";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import {
  Sparkles,
  Clock,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Play,
  Pause,
  RotateCcw,
  Users,
  Copy,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Zap,
  GitCompare,
  Pencil,
  Check,
  X,
  Map as MapIcon,
  FileText,
  Download,
  Presentation,
  ExternalLink,
} from "lucide-react";

// ── Session label helpers ─────────────────────────────────────────────────────

function deriveVisionLabel(goalType?: string | null): string {
  switch (goalType) {
    case "product-strategy": return "Product Vision";
    case "project-planning": return "Project Vision";
    case "team-decision": return "Decision Statement";
    case "retrospective": return "Retrospective Goals";
    case "brainstorm": return "Creative Vision";
    default: return "Vision Statement";
  }
}

function deriveActionLabel(goalType?: string | null): string {
  switch (goalType) {
    case "product-strategy": return "Product Roadmap";
    case "project-planning": return "Action Plan";
    case "team-decision": return "Decision & Action Plan";
    case "retrospective": return "Improvement Plan";
    case "brainstorm": return "Action Plan";
    default: return "Action Plan";
  }
}

function buildPageTitle(topic: string | null | undefined, label: string): string {
  const t = topic?.trim();
  return t ? `${t} — ${label}` : label;
}

export default function SessionPage() {
  const { sessionId: sessionIdStr } = useParams<{ sessionId: string }>();
  const sessionId = parseInt(sessionIdStr ?? "0");
  const [, navigate] = useLocation();
  const { user, loading: authLoading } = useAuth();

  // Global timer state
  const [localElapsed, setLocalElapsed] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Per-section timer state (local countdown only, resets when section changes)
  const [sectionElapsedLocal, setSectionElapsedLocal] = useState(0);
  const sectionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [sectionTimerRunning, setSectionTimerRunning] = useState(false);
  const [editingTime, setEditingTime] = useState(false);
  const [sectionMinutesOverride, setSectionMinutesOverride] = useState<Record<string, number>>({});
  const [editTimeValue, setEditTimeValue] = useState("");

  // Global timer — editable total duration
  const [totalMinutesOverride, setTotalMinutesOverride] = useState<number | null>(null);
  const [editingTotalTime, setEditingTotalTime] = useState(false);
  const [editTotalTimeValue, setEditTotalTimeValue] = useState("");

  // UI state
  const [examplesExpanded, setExamplesExpanded] = useState(false);

  // AI insight — cached per section so switching back doesn't re-fetch
  const aiInsightCache = useRef<Record<string, string>>({});
  const aiDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [aiInsightLoading, setAiInsightLoading] = useState(false);
  const [aiInsightError, setAiInsightError] = useState<string | null>(null);
  const [aiInsightSection, setAiInsightSection] = useState<string | null>(null);

  // AI section summary + gap analysis
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  // Editable AI insight — moderator can edit the auto-generated insight before synthesis
  // Key = section ID, value = edited text (overrides the cached AI insight for synthesis)
  const [editedInsights, setEditedInsights] = useState<Record<string, string>>({});
  const [editingInsightSection, setEditingInsightSection] = useState<string | null>(null);
  const [insightEditDraft, setInsightEditDraft] = useState("");

  // Editable gap analysis — moderator can edit before synthesis
  // Key = section ID, value = edited gap analysis text
  const [editedGapAnalyses, setEditedGapAnalyses] = useState<Record<string, string>>({});
  const [editingGapSection, setEditingGapSection] = useState<string | null>(null);
  const [gapEditDraft, setGapEditDraft] = useState("");

  // Local section override — lets any user browse past sections without updating server
  const [localNavSection, setLocalNavSection] = useState<string | null>(null);

  // Vision tab — persisted across section changes
  const [viewingVision, setViewingVision] = useState(false);
  const [visionSynthesisText, setVisionSynthesisText] = useState<string | null>(null);
  const [visionSynthesisLoading, setVisionSynthesisLoading] = useState(false);
  const visionTextRef = useRef<string | null>(null);

  // Execution Synthesis tab
  const [viewingExecution, setViewingExecution] = useState(false);
  const [executionSynthesisText, setExecutionSynthesisText] = useState<string | null>(null);
  const [executionSynthesisLoading, setExecutionSynthesisLoading] = useState(false);
  const executionTextRef = useRef<string | null>(null);

  // Final Report tab
  const [viewingFinalReport, setViewingFinalReport] = useState(false);
  const [finalReportText, setFinalReportText] = useState<string | null>(null);
  const [finalReportLoading, setFinalReportLoading] = useState(false);

  // Slide deck — stores the Felo PPTX download URL
  const [slideDecks, setSlideDecks] = useState<string | null>(null);
  const [slideDeckLoading, setSlideDeckLoading] = useState(false);

  const utils = trpc.useUtils();

  const { data: session } = trpc.session.get.useQuery(
    { sessionId },
    { enabled: !!sessionId, refetchInterval: 2000 },
  );

  const { data: rawSections = [] } = trpc.session.getSections.useQuery(
    { sessionId },
    { enabled: !!session },
  );
  const normalisedSections: NormalisedSection[] = rawSections.map((s) => normaliseSection(s as Parameters<typeof normaliseSection>[0]));

  // Dynamic labels derived from session goal type and topic
  const sessionVisionLabel = deriveVisionLabel(session?.goalType);
  const sessionActionLabel = deriveActionLabel(session?.goalType);

  const { data: participants = [] } = trpc.session.getParticipants.useQuery(
    { sessionId },
    { enabled: !!sessionId, refetchInterval: 5000 },
  );

  const { data: sectionLocks = [] } = trpc.session.getSectionLocks.useQuery(
    { sessionId },
    { enabled: !!sessionId, refetchInterval: 3000 },
  );

  // Load notes for summary generation
  const { data: currentNotes = [] } = trpc.notes.list.useQuery(
    { sessionId, section: session?.currentSection ?? (normalisedSections[0]?.sectionId ?? "customer-painpoints") },
    { enabled: !!sessionId && !!session },
  );

  const { data: myRole } = trpc.session.getMyRole.useQuery(
    { sessionId },
    { enabled: !!sessionId },
  );
  const isModerator = myRole?.role === "moderator";
  // serverSection = what the whole session is officially on; currentSection = what this user is viewing
  const serverSection = session?.currentSection ?? (normalisedSections[0]?.sectionId ?? "customer-painpoints");
  const serverIndex = getSectionIndex(serverSection, normalisedSections);
  const currentSection = localNavSection ?? serverSection;
  const currentSectionData = getSectionById(currentSection, normalisedSections);
  const currentIndex = getSectionIndex(currentSection, normalisedSections);
  const isCurrentSectionLocked = sectionLocks.some(
    (l) => l.section === currentSection && l.isLocked,
  );

  const sectionMinutes = sectionMinutesOverride[currentSection] ?? currentSectionData?.minutes ?? 8;
  const sectionDurationSeconds = sectionMinutes * 60;

  // ── Global timer sync ──────────────────────────────────────────────────────
  useEffect(() => {
    if (session) {
      if (session.timerStartedAt && !session.timerPausedAt) {
        const startMs = new Date(session.timerStartedAt).getTime();
        const baseElapsed = session.timerElapsedSeconds ?? 0;
        setLocalElapsed(baseElapsed + Math.floor((Date.now() - startMs) / 1000));
        setTimerRunning(true);
      } else {
        setLocalElapsed(session.timerElapsedSeconds ?? 0);
        setTimerRunning(false);
      }
    }
  }, [session?.timerStartedAt, session?.timerPausedAt, session?.timerElapsedSeconds]);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => setLocalElapsed((p) => p + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [timerRunning]);

  // ── Per-section timer (local, resets on section change) ────────────────────
  useEffect(() => {
    setSectionElapsedLocal(0);
    setSectionTimerRunning(false);
    setShowSummary(false);
    setSummaryText(null);
    if (sectionTimerRef.current) clearInterval(sectionTimerRef.current);
  }, [currentSection]);

  useEffect(() => {
    if (sectionTimerRunning) {
      sectionTimerRef.current = setInterval(() => setSectionElapsedLocal((p) => p + 1), 1000);
    } else {
      if (sectionTimerRef.current) clearInterval(sectionTimerRef.current);
    }
    return () => { if (sectionTimerRef.current) clearInterval(sectionTimerRef.current); };
  }, [sectionTimerRunning]);

  // ── Auto-fetch AI insight when section changes (debounced, cached) ──────────
  const aiQuery = trpc.ai.query.useMutation();
  const synthesiseVision = trpc.vision.synthesise.useMutation();
  const synthesiseExecution = trpc.execution.synthesise.useMutation();
  const generateFinalReport = trpc.execution.generateFinalReport.useMutation();
  const generateSlides = trpc.execution.generateSlides.useMutation();
  const summaryQuery = trpc.ai.query.useMutation();
  const updateInsightMutation = trpc.ai.updateInsight.useMutation();

  // ── Load saved AI history from DB to hydrate moderator edits on mount ─────────
  // This ensures that if the moderator edited an insight in a previous session visit,
  // those edits are restored into the local cache and editedInsights state.
  const { data: savedAiHistory } = trpc.ai.getHistory.useQuery(
    { sessionId },
    { enabled: !!sessionId, staleTime: 30_000 },
  );

  // Hydrate aiInsightCache and editedInsights from saved DB records (runs once when history loads)
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!savedAiHistory || hydratedRef.current) return;
    hydratedRef.current = true;
    const insightOverrides: Record<string, string> = {};
    const gapOverrides: Record<string, string> = {};
    // Group by section, keep the latest row per section
    const latestBySection: Record<string, { response: string; createdAt: Date }> = {};
    for (const row of savedAiHistory) {
      if (!row.response) continue; // skip rows with no response
      const existing = latestBySection[row.section];
      if (!existing || new Date(row.createdAt) > new Date(existing.createdAt)) {
        latestBySection[row.section] = { response: row.response, createdAt: new Date(row.createdAt) };
      }
    }
    for (const [section, { response }] of Object.entries(latestBySection)) {
      if (section.endsWith("-gap")) {
        // Gap analysis: strip the "-gap" suffix to get the real section ID
        const realSection = section.replace(/-gap$/, "");
        gapOverrides[realSection] = response;
      } else if (section === "vision-synthesis") {
        // Restore saved vision synthesis output
        if (!visionTextRef.current) {
          setVisionSynthesisText(response);
          visionTextRef.current = response;
        }
      } else if (section === "execution-synthesis") {
        // Restore saved execution synthesis output
        if (!executionTextRef.current) {
          setExecutionSynthesisText(response);
          executionTextRef.current = response;
        }
      } else if (section === "final-report") {
        // Restore saved final report
        setFinalReportText((prev) => prev ?? response);
      } else {
        // Regular AI insight for a discovery/execution section
        insightOverrides[section] = response;
        aiInsightCache.current[section] = response;
      }
    }
    if (Object.keys(insightOverrides).length > 0) {
      setEditedInsights((prev) => ({ ...insightOverrides, ...prev }));
    }
    if (Object.keys(gapOverrides).length > 0) {
      setEditedGapAnalyses((prev) => ({ ...gapOverrides, ...prev }));
    }
  }, [savedAiHistory]);

  useEffect(() => {
    if (!currentSection || !sessionId) return;

    // Immediately show cached result if available — tab switch is instant
    if (aiInsightCache.current[currentSection]) {
      setAiInsight(aiInsightCache.current[currentSection]);
      setAiInsightLoading(false);
      setAiInsightError(null);
      setAiInsightSection(currentSection);
      return;
    }

    // Clear previous debounce
    if (aiDebounceRef.current) clearTimeout(aiDebounceRef.current);

    // Reset insight for this section immediately (non-blocking)
    setAiInsight(null);
    setAiInsightError(null);
    setAiInsightSection(currentSection);
    setExamplesExpanded(false);

    // Debounce: only fire if user stays on this tab for 1.5s
    aiDebounceRef.current = setTimeout(() => {
      const sectionDef = getSectionById(currentSection, normalisedSections);
      if (!sectionDef) return;
      const seedQuestion = sectionDef.aiSeedQuestion ?? "";
      if (!seedQuestion) return;
      const sectionAtTrigger = currentSection;
      setAiInsightLoading(true);
      aiQuery.mutate(
        { sessionId, section: sectionAtTrigger, query: seedQuestion },
        {
          onSuccess: (data) => {
            // Only update if user is still on the same section
            // AND the moderator hasn't already saved a custom edit for this section
            aiInsightCache.current[sectionAtTrigger] = data.response;
            setAiInsightSection((s) => {
              if (s === sectionAtTrigger) {
                setAiInsight(data.response);
                setAiInsightLoading(false);
              }
              return s;
            });
          },
          onError: (e) => {
            const isRateLimit = e.message?.includes("Rate") || e.message?.includes("rate") || e.message?.includes("429");
            setAiInsightSection((s) => {
              if (s === sectionAtTrigger) {
                setAiInsightLoading(false);
                setAiInsightError(isRateLimit
                  ? "AI is busy — click Retry to load insights for this section."
                  : "Could not load AI insight. Click Retry to try again."
                );
              }
              return s;
            });
          },
        },
      );
    }, 1500);

    return () => { if (aiDebounceRef.current) clearTimeout(aiDebounceRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSection, sessionId, normalisedSections.length]);

  // ── tRPC mutations ─────────────────────────────────────────────────────────
  const updateSection = trpc.session.updateSection.useMutation({
    onSuccess: () => utils.session.get.invalidate({ sessionId }),
    onError: (e) => toast.error(e.message),
  });
  const updateStatus = trpc.session.updateStatus.useMutation({
    onSuccess: () => utils.session.get.invalidate({ sessionId }),
  });
  const updateTimer = trpc.session.updateTimer.useMutation({
    onSuccess: () => utils.session.get.invalidate({ sessionId }),
  });
  const setSectionLock = trpc.session.setSectionLock.useMutation({
    onSuccess: () => utils.session.getSectionLocks.invalidate({ sessionId }),
  });

  const canGoBack = currentIndex > 0;
  const canGoForward = currentIndex < normalisedSections.length - 1;

  const handlePrevSection = () => {
    if (!isModerator || !canGoBack) return;
    setViewingVision(false);
    setViewingExecution(false);
    setViewingFinalReport(false);
    updateSection.mutate({ sessionId, section: normalisedSections[currentIndex - 1]?.sectionId });
  };

  const EXECUTION_SYNTHESIS_AFTER_INDEX = normalisedSections.length - 1;

  const handleNextSection = () => {
    if (!isModerator) return;
    // If on last execution section, trigger execution synthesis instead of navigating
    if (normalisedSections.length > 0 && currentIndex === EXECUTION_SYNTHESIS_AFTER_INDEX) {
      triggerExecutionSynthesis();
      return;
    }
    if (!canGoForward) return;
    const nextSection = normalisedSections[currentIndex + 1];
    setViewingVision(false);
    setViewingExecution(false);
    setViewingFinalReport(false);
    updateSection.mutate({ sessionId, section: nextSection.sectionId });
    if (currentIndex === getVisionSynthesisAfterIndex(normalisedSections)) {
      triggerVisionSynthesis();
    }
  };

  const triggerVisionSynthesis = () => {
    setViewingVision(true);
    setVisionSynthesisLoading(true);
    setVisionSynthesisText(null);
    visionTextRef.current = null;
    // Use the new dedicated vision.synthesise procedure which:
    // - reads all sticky notes from all 4 discovery sections directly (primary source)
    // - uses moderator-edited AI insights and gap analyses as supplementary context
    synthesiseVision.mutate(
      {
        sessionId,
        editedInsights: Object.keys(editedInsights).length > 0 ? editedInsights : undefined,
        editedGapAnalysis: Object.keys(editedGapAnalyses).length > 0 ? editedGapAnalyses : undefined,
      },
      {
        onSuccess: (data) => {
          setVisionSynthesisText(data.response);
          visionTextRef.current = data.response;
          setVisionSynthesisLoading(false);
        },
        onError: () => { setVisionSynthesisLoading(false); toast.error("Vision synthesis failed — try again"); },
      },
    );
  };

  const triggerExecutionSynthesis = () => {
    setViewingExecution(true);
    setViewingVision(false);
    setViewingFinalReport(false);
    setExecutionSynthesisLoading(true);
    setExecutionSynthesisText(null);
    executionTextRef.current = null;
    synthesiseExecution.mutate(
      {
        sessionId,
        editedInsights: Object.keys(editedInsights).length > 0 ? editedInsights : undefined,
        editedVisionStatement: visionSynthesisText ?? undefined,
      },
      {
        onSuccess: (data) => {
          setExecutionSynthesisText(data.response);
          executionTextRef.current = data.response;
          setExecutionSynthesisLoading(false);
        },
        onError: () => {
          setExecutionSynthesisLoading(false);
          toast.error("Execution synthesis failed — try again");
        },
      },
    );
  };

  const triggerFinalReport = () => {
    setViewingFinalReport(true);
    setViewingVision(false);
    setViewingExecution(false);
    setFinalReportLoading(true);
    setFinalReportText(null);
    setSlideDecks(null);
    generateFinalReport.mutate(
      {
        sessionId,
        editedVisionStatement: visionSynthesisText ?? undefined,
        editedExecutionRoadmap: executionSynthesisText ?? undefined,
      },
      {
        onSuccess: (data) => {
          setFinalReportText(data.response);
          setFinalReportLoading(false);
          // Persist to DB so it survives page reload
          updateInsightMutation.mutate(
            { sessionId, section: "final-report", response: data.response },
            { onError: () => {} }, // silent — not critical
          );
        },
        onError: () => {
          setFinalReportLoading(false);
          toast.error("Final report generation failed — try again");
        },
      },
    );
  };

  const triggerSlides = () => {
    if (!finalReportText) return;
    setSlideDeckLoading(true);
    generateSlides.mutate(
      {
        sessionId,
        finalReportText,
        visionText: visionSynthesisText ?? undefined,
        executionText: executionSynthesisText ?? undefined,
      },
      {
        onSuccess: (data) => {
          setSlideDecks(data.html);
          setSlideDeckLoading(false);
          toast.success("Slide deck ready — click Open Slides to view!");
        },
        onError: () => {
          setSlideDeckLoading(false);
          toast.error("Slide deck generation failed — try again");
        },
      },
    );
  };

  const handleSaveVisionEdit = (text: string) => {
    setVisionSynthesisText(text);
    visionTextRef.current = text;
    // Persist to DB via vision.update finalStatement field
    updateInsightMutation.mutate(
      { sessionId, section: "vision-synthesis", response: text },
      { onError: () => toast.error("Failed to save vision edits") },
    );
    toast.success("Vision statement saved");
  };

  const handleTimerToggle = () => {
    if (timerRunning) {
      updateTimer.mutate({ sessionId, action: "pause", elapsedSeconds: localElapsed });
    } else {
      if (session?.status === "waiting") updateStatus.mutate({ sessionId, status: "active" });
      updateTimer.mutate({ sessionId, action: "start" });
    }
  };

  const handleTimerReset = () => {
    updateTimer.mutate({ sessionId, action: "reset" });
    setLocalElapsed(0);
  };

  const handleLockToggle = () => {
    setSectionLock.mutate({ sessionId, section: currentSection, isLocked: !isCurrentSectionLocked });
  };

  const handleSectionTimerToggle = () => {
    setSectionTimerRunning((r) => !r);
  };

  const handleSectionTimerReset = () => {
    setSectionElapsedLocal(0);
    setSectionTimerRunning(false);
  };

  const handleEditTimeConfirm = () => {
    const mins = parseInt(editTimeValue);
    if (!isNaN(mins) && mins > 0 && mins <= 60) {
      setSectionMinutesOverride((prev) => ({ ...prev, [currentSection]: mins }));
      setSectionElapsedLocal(0);
    }
    setEditingTime(false);
  };

  const handleEditTotalTimeConfirm = () => {
    const mins = parseInt(editTotalTimeValue);
    if (!isNaN(mins) && mins > 0 && mins <= 240) {
      setTotalMinutesOverride(mins);
      setLocalElapsed(0);
    }
    setEditingTotalTime(false);
  };

  const handleGenerateSummary = () => {
    if (currentNotes.length === 0) {
      toast.error("No notes yet — add some inputs first before generating a summary.");
      return;
    }
    setSummaryLoading(true);
    setShowSummary(true);
    setSummaryText(null);
    const notesList = currentNotes.map((n) => `- ${n.content}`).join("\n");
    const sectionLabel = currentSectionData?.label ?? currentSection;
    // Use a section-specific key so gap analyses are stored per section
    const gapSection = `${currentSection}-gap`;
    summaryQuery.mutate(
      {
        sessionId,
        section: gapSection,
        query: `The team has submitted the following inputs for the section "${sectionLabel}":\n\n${notesList}\n\nAnalyse these inputs and respond using EXACTLY these four ## headings (no other structure):\n\n## Team Summary\nSynthesise the 3–5 key themes from the team's inputs in 2–4 sentences.\n\n## Aligned\nWhere the team's inputs are well-supported by market evidence and research. Be specific.\n\n## Gaps\nImportant areas the team hasn't covered that the market considers critical for marketing effectiveness data products. Be direct.\n\n## Probing Questions\n2–3 specific, actionable questions to deepen the discussion based on the gaps identified.\n\nBe concise and constructive. This is a live workshop.`,
      },
      {
        onSuccess: (data) => { setSummaryText(data.response); setSummaryLoading(false); },
        onError: () => { setSummaryLoading(false); toast.error("Summary generation failed — try again"); },
      },
    );
  };

  // ── Moderator edit handlers for AI insight ─────────────────────────────────
  const handleStartEditInsight = () => {
    const currentText = editedInsights[currentSection] ?? aiInsight ?? "";
    setInsightEditDraft(currentText);
    setEditingInsightSection(currentSection);
  };

  const handleSaveInsightEdit = () => {
    if (!insightEditDraft.trim()) return;
    setEditedInsights((prev) => ({ ...prev, [currentSection]: insightEditDraft }));
    // Also update the cache so the panel shows the edited version
    aiInsightCache.current[currentSection] = insightEditDraft;
    setAiInsight(insightEditDraft);
    setEditingInsightSection(null);
    // Persist to DB
    updateInsightMutation.mutate(
      { sessionId, section: currentSection, response: insightEditDraft },
      { onError: () => toast.error("Failed to save insight edit") },
    );
    toast.success("AI insight updated — will be used in vision synthesis");
  };

  const handleCancelInsightEdit = () => {
    setEditingInsightSection(null);
    setInsightEditDraft("");
  };

  // ── Moderator edit handlers for gap analysis ───────────────────────────────
  const handleStartEditGap = () => {
    const currentText = editedGapAnalyses[currentSection] ?? summaryText ?? "";
    setGapEditDraft(currentText);
    setEditingGapSection(currentSection);
  };

  const handleSaveGapEdit = () => {
    if (!gapEditDraft.trim()) return;
    setEditedGapAnalyses((prev) => ({ ...prev, [currentSection]: gapEditDraft }));
    setSummaryText(gapEditDraft);
    setEditingGapSection(null);
    // Persist to DB
    updateInsightMutation.mutate(
      { sessionId, section: `${currentSection}-gap`, response: gapEditDraft },
      { onError: () => toast.error("Failed to save gap analysis edit") },
    );
    toast.success("Gap analysis updated — will be used in vision synthesis");
  };

  const handleCancelGapEdit = () => {
    setEditingGapSection(null);
    setGapEditDraft("");
  };

  // ── Derived values ─────────────────────────────────────────────────────────
  const totalSeconds = (totalMinutesOverride ?? getTotalMinutes(normalisedSections)) * 60;
  const progress = Math.min((localElapsed / totalSeconds) * 100, 100);
  const remaining = Math.max(totalSeconds - localElapsed, 0);
  const sectionRemaining = Math.max(sectionDurationSeconds - sectionElapsedLocal, 0);
  const sectionOverrun = sectionElapsedLocal > sectionDurationSeconds;
  const sectionProgress = Math.min((sectionElapsedLocal / sectionDurationSeconds) * 100, 100);
  const phaseColors: Record<string, { label: string; text: string; accent: string }> = {
    context: { label: "Context", text: "text-amber-700", accent: "bg-amber-50 border-amber-400/50 text-amber-700" },
    vision:  { label: "Vision",  text: "text-violet-700", accent: "bg-violet-50 border-violet-400/50 text-violet-700" },
    action:  { label: "Action",  text: "text-sky-700", accent: "bg-sky-50 border-sky-400/50 text-sky-700" },
    // legacy fallbacks:
    discovery: { label: "Context", text: "text-amber-700", accent: "bg-amber-50 border-amber-400/50 text-amber-700" },
    execution:  { label: "Action",  text: "text-sky-700", accent: "bg-sky-50 border-sky-400/50 text-sky-700" },
  };
  const currentPhase = currentSectionData?.phase ?? "context";
  const phaseLabel = phaseColors[currentPhase]?.label ?? currentSectionData?.phaseLabel ?? "Context";
  const phaseColor = phaseColors[currentPhase]?.text ?? "text-amber-700";
  const phaseAccent = phaseColors[currentPhase]?.accent ?? "bg-amber-50 border-amber-400/50 text-amber-700";

  if (authLoading || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">

      {/* ══ STICKY HEADER (row 1) ══════════════════════════════════════════════ */}
      <header className="border-b border-border bg-card shadow-sm">
        <div className="flex items-center gap-3 px-4 py-2.5">
          {/* Session identity */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-foreground truncate max-w-[180px]">{session.title}</h1>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="font-mono tracking-wider">{session.code}</span>
                <button onClick={() => { navigator.clipboard.writeText(session.code); toast.success("Code copied!"); }} className="hover:text-primary transition-colors">
                  <Copy className="w-3 h-3" />
                </button>
                {isModerator && (
                  <span className="px-1.5 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-medium">Moderator</span>
                )}
              </div>
            </div>
          </div>

          {/* Global session timer */}
          <div className="flex items-center gap-1.5 ml-2">
            {/* Clickable timer display — click to start/pause (moderator only) */}
            <button
              onClick={isModerator ? handleTimerToggle : undefined}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono text-sm font-semibold transition-all ${
                remaining < 300 ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
                : remaining < 600 ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                : "border-border/60 bg-card text-foreground"
              } ${isModerator ? "hover:border-primary/50 hover:text-primary cursor-pointer" : "cursor-default"}`}
              title={isModerator ? (timerRunning ? "Click to pause" : "Click to start") : undefined}
            >
              {isModerator && (timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />)}
              {!isModerator && <Clock className="w-3.5 h-3.5" />}
              {formatTime(remaining)}
            </button>
            {isModerator && (
              <div className="flex items-center gap-1">
                <button onClick={handleTimerReset} className="w-7 h-7 rounded-lg border border-border/60 bg-card hover:border-border/80 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all" title="Reset session timer">
                  <RotateCcw className="w-3 h-3" />
                </button>
                {editingTotalTime ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      value={editTotalTimeValue}
                      onChange={(e) => setEditTotalTimeValue(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleEditTotalTimeConfirm(); if (e.key === "Escape") setEditingTotalTime(false); }}
                      className="w-14 h-7 text-xs text-center bg-card border border-primary/40 rounded-md text-foreground focus:outline-none focus:border-primary font-mono"
                      placeholder="min"
                      autoFocus
                    />
                    <button onClick={handleEditTotalTimeConfirm} className="w-7 h-7 rounded-lg border border-primary/40 flex items-center justify-center text-primary hover:bg-primary/10 transition-all">
                      <Check className="w-3 h-3" />
                    </button>
                    <button onClick={() => setEditingTotalTime(false)} className="w-7 h-7 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button onClick={() => { setEditTotalTimeValue(String(totalMinutesOverride ?? getTotalMinutes(normalisedSections))); setEditingTotalTime(true); }} className="w-7 h-7 rounded-lg border border-border/60 bg-card hover:border-primary/50 hover:text-primary flex items-center justify-center text-muted-foreground transition-all" title="Edit total session time">
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Progress bar */}
          <div className="flex-1 mx-2">
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-primary/60 to-primary rounded-full transition-all duration-1000" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {/* Participants */}
          <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
            <Users className="w-3.5 h-3.5" />
            <span>{participants.length}</span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isModerator && (
              <button onClick={handleLockToggle} className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all ${isCurrentSectionLocked ? "border-amber-500/40 bg-amber-500/10 text-amber-600" : "border-border/60 bg-card text-muted-foreground hover:border-border/80"}`} title={isCurrentSectionLocked ? "Unlock board" : "Lock board"}>
                {isCurrentSectionLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>
            )}
            <button onClick={() => navigate(`/summary/${sessionId}`)} className="w-7 h-7 rounded-lg border border-border/60 bg-card text-muted-foreground hover:border-primary/50 hover:text-primary flex items-center justify-center transition-all" title="Session summary">
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ══ STICKY SECTION NAV (row 2) ════════════════════════════════════════ */}
      <div className="border-b border-border bg-background">
        <div className="flex items-center gap-0.5 px-4 py-2 overflow-x-auto" style={{ scrollbarWidth: "none" }}>

          {/* Dynamic phase nav — group sections by phase */}
          {(["context", "discovery", "vision", "action", "execution"] as string[])
            .filter((phase, idx, arr) => arr.indexOf(phase) === idx) // dedupe
            .map((phase) => {
              const phaseSections = normalisedSections.filter((s) => s.phase === phase);
              if (phaseSections.length === 0) return null;
              const phaseInfo = phaseColors[phase];
              const phaseText = phaseInfo?.text ?? "text-muted-foreground";
              const phaseLabelText = phaseInfo?.label ?? (phaseSections[0]?.phaseLabel ?? phase);
              return (
                <div key={phase} className="flex items-center gap-1">
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${phaseText} mr-2 pl-1 shrink-0 border-l-2 ${phaseText.replace("text-", "border-").replace("700", "500") + "/50"} pl-2`}>{phaseLabelText}</span>
                  {phaseSections.map((section) => {
                    const globalIdx = getSectionIndex(section.sectionId, normalisedSections);
                    const isActive = section.sectionId === currentSection && !viewingVision && !viewingExecution && !viewingFinalReport;
                    const isPast = globalIdx < currentIndex;
                    return (
                      <button
                        key={section.sectionId}
                        onClick={() => {
                          if (!isModerator) return;
                          setViewingVision(false);
                          setViewingExecution(false);
                          setViewingFinalReport(false);
                          updateSection.mutate({ sessionId, section: section.sectionId });
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-all ${
                          isActive
                            ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                            : isPast
                              ? "text-muted-foreground/60 hover:text-foreground font-normal"
                              : "text-muted-foreground/70 hover:text-foreground font-normal"
                        }`}
                      >
                        {isPast ? <CheckCircle2 className="w-3 h-3 shrink-0 text-amber-500/60" /> : isActive ? null : <span className="w-3.5 h-3.5 rounded-full border border-current/40 text-[9px] flex items-center justify-center shrink-0 opacity-60">{globalIdx + 1}</span>}
                        {section.shortLabel}
                        {isActive && <span className="text-[10px] opacity-60 font-normal">{section.minutes}m</span>}
                      </button>
                    );
                  })}
                </div>
              );
            })
          }

          {/* ── Vision output tab ── */}
          <div className="flex items-center gap-1 mx-3 shrink-0">
            <div className="w-px h-5 bg-border/50" />
            <button
              onClick={() => {
                if (visionTextRef.current) {
                  setViewingVision(true);
                  setViewingExecution(false);
                  setViewingFinalReport(false);
                } else if (isModerator) {
                  triggerVisionSynthesis();
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                viewingVision
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : visionTextRef.current
                    ? "border border-primary/40 text-primary hover:bg-primary/10"
                    : isModerator
                      ? "border border-dashed border-violet-400/40 text-violet-500/70 hover:text-violet-600 hover:border-violet-400/70"
                      : "text-muted-foreground/30 cursor-default"
              }`}
              title={visionTextRef.current ? `View ${sessionVisionLabel}` : isModerator ? `Generate ${sessionVisionLabel}` : "Moderator will synthesise vision"}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              Vision
              {visionTextRef.current && !viewingVision && <CheckCircle2 className="w-3 h-3 text-primary/60" />}
            </button>
            <div className="w-px h-5 bg-border/50" />
          </div>

          {/* ── Synthesis outputs (Roadmap + Report) ── */}
          <div className="flex items-center gap-1 mx-3 shrink-0">
            <div className="w-px h-5 bg-border/50" />
            <button
              onClick={() => {
                if (!executionTextRef.current) return;
                setViewingExecution(true);
                setViewingVision(false);
                setViewingFinalReport(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                viewingExecution
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : executionTextRef.current
                    ? "border border-sky-500/40 text-sky-700 hover:bg-sky-500/10"
                    : "text-muted-foreground/30 cursor-default"
              }`}
              title={executionTextRef.current ? `View ${sessionActionLabel}` : "Complete action sections first"}
            >
              <MapIcon className="w-3 h-3 shrink-0" />
              {sessionActionLabel}
              {executionTextRef.current && !viewingExecution && <CheckCircle2 className="w-3 h-3 text-sky-600/60" />}
            </button>
            <button
              onClick={() => {
                if (!finalReportText) return;
                setViewingFinalReport(true);
                setViewingVision(false);
                setViewingExecution(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                viewingFinalReport
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : finalReportText
                    ? "border border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10"
                    : "text-muted-foreground/30 cursor-default"
              }`}
              title={finalReportText ? "View Final Report" : "Generate execution roadmap first"}
            >
              <FileText className="w-3 h-3 shrink-0" />
              Report
              {finalReportText && !viewingFinalReport && <CheckCircle2 className="w-3 h-3 text-emerald-400/60" />}
            </button>
          </div>

          {/* ── Moderator nav controls (dominant CTA at far right) ── */}
          {isModerator && (
            <div className="flex items-center gap-2 ml-auto shrink-0">
              <button
                onClick={handlePrevSection}
                disabled={!canGoBack}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-muted-foreground hover:text-foreground disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                onClick={handleNextSection}
                disabled={!(normalisedSections.length > 0 && currentIndex === EXECUTION_SYNTHESIS_AFTER_INDEX) && !canGoForward}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
              >
                {normalisedSections.length > 0 && currentIndex === EXECUTION_SYNTHESIS_AFTER_INDEX ? (
                  <><MapIcon className="w-3 h-3" />Synthesise {sessionActionLabel}</>
                ) : normalisedSections.length > 0 && currentIndex === getVisionSynthesisAfterIndex(normalisedSections) ? (
                  <><Sparkles className="w-3 h-3" />Synthesise {sessionVisionLabel}</>
                ) : (
                  <>Next <ChevronRight className="w-3.5 h-3.5" /></>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
      {/* ══ MAIN CONTENT AREA ══════════════════════════════════════════════════════════════════════════════════════════ */}
      {viewingFinalReport ? (
        <FinalReportTabPage
          finalReportText={finalReportText}
          finalReportLoading={finalReportLoading}
          visionSynthesisText={visionSynthesisText}
          executionSynthesisText={executionSynthesisText}
          slideDecks={slideDecks}
          slideDeckLoading={slideDeckLoading}
          isModerator={isModerator}
          onBack={() => { setViewingFinalReport(false); setViewingExecution(true); }}
          onRegenerate={triggerFinalReport}
          onGenerateSlides={triggerSlides}
        />
      ) : viewingExecution ? (
        <ExecutionTabPage
          executionSynthesisLoading={executionSynthesisLoading}
          executionSynthesisText={executionSynthesisText}
          isModerator={isModerator}
          sessionTopic={session?.topic}
          sessionGoalType={session?.goalType}
          onBack={() => { setViewingExecution(false); setViewingVision(true); }}
          onRegenerate={triggerExecutionSynthesis}
          onGenerateFinalReport={triggerFinalReport}
          onSaveExecutionEdit={(text) => {
            setExecutionSynthesisText(text);
            executionTextRef.current = text;
            updateInsightMutation.mutate(
              { sessionId, section: "execution-synthesis", response: text },
              { onError: () => toast.error("Failed to save execution edits") },
            );
            toast.success("Action synthesis saved");
          }}
        />
      ) : viewingVision ? (
        <VisionTabPage
          visionSynthesisLoading={visionSynthesisLoading}
          visionSynthesisText={visionSynthesisText}
          sessionTopic={session?.topic}
          sessionGoalType={session?.goalType}
          onBack={() => setViewingVision(false)}
          onContinue={() => {
            setViewingVision(false);
            // Advance to first action/execution section
            const firstExecution = normalisedSections.find(s => s.phase === "action" || s.phase === "execution");
            if (firstExecution && isModerator) {
              updateSection.mutate({ sessionId, section: firstExecution.sectionId });
            }
          }}
          isModerator={isModerator}
          onRegenerate={() => {
            triggerVisionSynthesis();
          }}
          onSaveVisionEdit={handleSaveVisionEdit}
          onViewExecution={() => { setViewingExecution(true); setViewingVision(false); }}
          executionSynthesisText={executionSynthesisText}
        />
      ) : (
      <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Section header strip */}
        <div className="px-5 pt-4 pb-3 border-b border-border bg-card shrink-0">
          <div className="flex items-start gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${phaseColor}`}>{phaseLabel} · {currentIndex + 1} of {normalisedSections.length}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full border ${phaseAccent}`}>{phaseLabel}</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground leading-snug mb-1">
                {currentSectionData?.question}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                {currentSectionData?.tagline}
              </p>
            </div>

            {/* Per-section countdown timer */}
            <div className="shrink-0 flex flex-col items-end gap-1.5">
              <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${
                sectionOverrun ? "border-rose-500/40 bg-rose-500/10" : sectionRemaining < 60 ? "border-amber-500/40 bg-amber-500/10" : "border-border/50 bg-card/80"
              }`}>
                <div className="flex flex-col items-center">
                  <span className={`font-mono text-lg font-bold leading-none ${sectionOverrun ? "text-rose-400" : sectionRemaining < 60 ? "text-amber-600" : "text-foreground"}`}>
                    {sectionOverrun ? "+" : ""}{formatTime(sectionOverrun ? sectionElapsedLocal - sectionDurationSeconds : sectionRemaining)}
                  </span>
                  <span className="text-[9px] text-muted-foreground/60 mt-0.5">section</span>
                </div>
                {/* Section timer progress ring */}
                <div className="relative w-8 h-8">
                  <svg className="w-8 h-8 -rotate-90" viewBox="0 0 32 32">
                    <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-muted/30" />
                    <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2.5"
                      className={sectionOverrun ? "text-rose-400" : sectionRemaining < 60 ? "text-amber-600" : "text-primary"}
                      strokeDasharray={`${2 * Math.PI * 13}`}
                      strokeDashoffset={`${2 * Math.PI * 13 * (1 - sectionProgress / 100)}`}
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                {isModerator && (
                  <div className="flex items-center gap-1">
                    <button onClick={handleSectionTimerToggle} className="w-6 h-6 rounded-md border border-border/50 flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/40 transition-all" title={sectionTimerRunning ? "Pause section timer" : "Start section timer"}>
                      {sectionTimerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    </button>
                    <button onClick={handleSectionTimerReset} className="w-6 h-6 rounded-md border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all" title="Reset section timer">
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                    {editingTime ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editTimeValue}
                          onChange={(e) => setEditTimeValue(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") handleEditTimeConfirm(); if (e.key === "Escape") setEditingTime(false); }}
                          className="w-12 h-6 text-xs text-center bg-card border border-primary/40 rounded-md text-foreground focus:outline-none focus:border-primary"
                          placeholder="min"
                          autoFocus
                        />
                        <button onClick={handleEditTimeConfirm} className="w-6 h-6 rounded-md border border-primary/40 flex items-center justify-center text-primary hover:bg-primary/10 transition-all">
                          <Check className="w-3 h-3" />
                        </button>
                        <button onClick={() => setEditingTime(false)} className="w-6 h-6 rounded-md border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => { setEditTimeValue(String(sectionMinutes)); setEditingTime(true); }} className="w-6 h-6 rounded-md border border-border/50 flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/40 transition-all" title="Edit section time">
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Examples accordion */}
          {currentSectionData?.examples && (
            <div className="mt-3">
              <button
                onClick={() => setExamplesExpanded(!examplesExpanded)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Zap className="w-3 h-3 text-primary/60" />
                Example prompts to spark discussion
                {examplesExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              {examplesExpanded && (
                <div className="mt-2 grid grid-cols-2 md:grid-cols-3 gap-1.5">
                  {currentSectionData.examples.map((ex, i) => (
                    <div key={i} className="px-3 py-2 rounded-lg bg-muted/30 border border-border/30 text-xs text-muted-foreground leading-relaxed">
                      {ex}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Two-panel content area ── */}
        <div className="flex flex-1 min-h-0">

          {/* LEFT PANEL: Group Input */}
          <div className="flex flex-col min-h-0 border-r border-border/30" style={{ width: "55%" }}>
            <div className="px-4 py-2.5 border-b border-border/20 shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-primary/60" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Team Input</span>
                <span className="text-[10px] text-muted-foreground/50">— add your notes below</span>
              </div>
              {isCurrentSectionLocked && (
                <span className="flex items-center gap-1 text-[10px] text-amber-600/80 border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 rounded-full">
                  <Lock className="w-2.5 h-2.5" />
                  Locked
                </span>
              )}
            </div>

            {/* Sticky board */}
            <div className="flex-1 min-h-0 overflow-hidden">
              <StickyBoard
                sessionId={sessionId}
                section={currentSection}
                isModerator={isModerator}
                isLocked={isCurrentSectionLocked}
              />
            </div>

            {/* Moderator summary button */}
            {isModerator && (
              <div className="px-4 py-3 border-t border-border/30 bg-card/40 shrink-0">
                <button
                  onClick={handleGenerateSummary}
                  disabled={summaryLoading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-primary/30 bg-primary/10 text-primary text-sm font-medium hover:bg-primary/20 hover:border-primary/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {summaryLoading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
                      Generating summary & gap analysis…
                    </>
                  ) : (
                    <>
                      <GitCompare className="w-4 h-4" />
                      Generate Section Summary + Gap Analysis
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* RIGHT PANEL: AI Research Insights */}
          <div className="flex flex-col min-h-0" style={{ width: "45%" }}>
            <div className="px-4 py-2.5 border-b border-border/20 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-amber-400/60" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">AI Research Insights</span>
              <span className="text-[10px] text-muted-foreground/40 ml-auto">Auto-generated for this section</span>
            </div>

            <div className="p-4 space-y-4">

              {/* Section summary + gap analysis (shown after moderator triggers it) */}
              {showSummary && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 overflow-hidden">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-primary/20 bg-primary/10">
                    <GitCompare className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold text-primary">Section Summary + Gap Analysis</span>
                    {/* Moderator edit controls */}
                    {isModerator && summaryText && !summaryLoading && (
                      <div className="ml-auto flex items-center gap-1">
                        {editingGapSection === currentSection ? (
                          <>
                            <button
                              onClick={handleSaveGapEdit}
                              className="flex items-center gap-1 px-2 py-1 rounded-md bg-primary/20 border border-primary/40 text-primary text-[10px] font-medium hover:bg-primary/30 transition-all"
                              title="Save edits"
                            >
                              <Check className="w-3 h-3" />
                              Save
                            </button>
                            <button
                              onClick={handleCancelGapEdit}
                              className="flex items-center gap-1 px-2 py-1 rounded-md border border-border/50 text-muted-foreground text-[10px] hover:text-foreground transition-all"
                              title="Cancel"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={handleStartEditGap}
                            className="flex items-center gap-1 px-2 py-1 rounded-md border border-border/50 text-muted-foreground text-[10px] hover:text-primary hover:border-primary/40 transition-all"
                            title="Edit gap analysis before synthesis"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                        {editedGapAnalyses[currentSection] && editingGapSection !== currentSection && (
                          <span className="text-[10px] text-primary/60 bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">Edited</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    {summaryLoading ? (
                      <div className="flex items-center gap-2 py-4 justify-center">
                        <div className="w-4 h-4 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
                        <span className="text-xs text-muted-foreground">Analysing team inputs vs. market research…</span>
                      </div>
                    ) : editingGapSection === currentSection ? (
                      <textarea
                        value={gapEditDraft}
                        onChange={(e) => setGapEditDraft(e.target.value)}
                        className="w-full min-h-[200px] bg-background/60 border border-primary/30 rounded-lg p-3 text-xs text-foreground leading-relaxed font-mono resize-y focus:outline-none focus:border-primary/60 transition-colors"
                        placeholder="Edit the gap analysis text…"
                        autoFocus
                      />
                    ) : summaryText ? (
                      <SummaryCards content={summaryText} />
                    ) : null}
                  </div>
                </div>
              )}

              {/* Auto AI insight */}
              <AIInsightPanel
                sectionId={currentSection}
                aiInsight={aiInsight}
                aiInsightLoading={aiInsightLoading}
                aiInsightError={aiInsightError}
                sessionId={sessionId}
                isModerator={isModerator}
                isEditing={editingInsightSection === currentSection}
                editDraft={insightEditDraft}
                onEditDraftChange={setInsightEditDraft}
                onStartEdit={handleStartEditInsight}
                onSaveEdit={handleSaveInsightEdit}
                onCancelEdit={handleCancelInsightEdit}
                hasEdits={!!editedInsights[currentSection]}
                onRetry={() => {
                  // Clear cache for this section and re-trigger
                  delete aiInsightCache.current[currentSection];
                  setAiInsightError(null);
                  setAiInsight(null);
                  const sectionDef = getSectionById(currentSection, normalisedSections);
                  if (!sectionDef) return;
                  const sectionAtTrigger = currentSection;
                  setAiInsightLoading(true);
                  aiQuery.mutate(
                    { sessionId, section: sectionAtTrigger, query: sectionDef.aiSeedQuestion ?? "" },
                    {
                      onSuccess: (data) => {
                        aiInsightCache.current[sectionAtTrigger] = data.response;
                        setAiInsight(data.response);
                        setAiInsightLoading(false);
                      },
                      onError: (e) => {
                        const isRateLimit = e.message?.includes("Rate") || e.message?.includes("rate") || e.message?.includes("429");
                        setAiInsightLoading(false);
                        setAiInsightError(isRateLimit
                          ? "AI is still busy — please wait a moment and try again."
                          : "Could not load AI insight. Click Retry to try again."
                        );
                      },
                    },
                  );
                }}
              />
            </div>

            {/* Free-form AI query input */}
            <AIPanelInput sessionId={sessionId} currentSection={currentSection} />
          </div>

        </div>

        {/* ── Vision Synthesis CTA — appears on last context/vision section ── */}
        {isModerator && currentIndex === getVisionSynthesisAfterIndex(normalisedSections) && (() => {
          const _visionLabel = deriveVisionLabel(session?.goalType);
          const _visionTitle = buildPageTitle(session?.topic, _visionLabel);
          return (
            <div className="shrink-0 border-t border-violet-500/20 bg-gradient-to-r from-violet-500/8 to-primary/8 px-5 py-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/25 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-violet-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Ready to synthesise your {_visionLabel}?</p>
                    <p className="text-xs text-muted-foreground">AI will synthesise all team input and research from the context + vision phases into a structured {_visionLabel.toLowerCase()}.</p>
                  </div>
                </div>
                <button
                  onClick={triggerVisionSynthesis}
                  disabled={visionSynthesisLoading}
                  className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-600 text-white text-sm font-semibold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {visionSynthesisLoading ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Synthesise {_visionTitle}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })()}

      </div>
      )}

    </div>
  );
}

// ── Vision Tab Page ──────────────────────────────────────────────────────────

function VisionTabPage({
  visionSynthesisLoading,
  visionSynthesisText,
  sessionTopic,
  sessionGoalType,
  onBack,
  onContinue,
  isModerator,
  onRegenerate,
  onSaveVisionEdit,
  onViewExecution,
  executionSynthesisText,
}: {
  visionSynthesisLoading: boolean;
  visionSynthesisText: string | null;
  sessionTopic?: string | null;
  sessionGoalType?: string | null;
  onBack: () => void;
  onContinue: () => void;
  isModerator: boolean;
  onRegenerate: () => void;
  onSaveVisionEdit?: (text: string) => void;
  onViewExecution?: () => void;
  executionSynthesisText?: string | null;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const visionLabel = deriveVisionLabel(sessionGoalType);
  const visionPageTitle = buildPageTitle(sessionTopic, visionLabel);
  const actionLabel = deriveActionLabel(sessionGoalType);

  const handleStartEdit = () => {
    setEditDraft(visionSynthesisText ?? "");
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    if (editDraft.trim()) {
      onSaveVisionEdit?.(editDraft.trim());
    }
    setIsEditing(false);
  };

  return (
    <div className="flex flex-col">
      {/* Vision tab header */}
      <div className="px-5 pt-4 pb-3 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-primary/60">Vision Synthesis</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full border bg-primary/10 border-primary/30 text-primary">Part 1 Output</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground leading-snug">
                {visionPageTitle}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                AI-synthesised from your team's context and vision inputs. Review, discuss, and refine before moving to the action phase.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground hover:border-border/80 transition-all"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Context
            </button>
            {isModerator && visionSynthesisText && !isEditing && (
              <button
                onClick={handleStartEdit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-primary hover:border-primary/40 transition-all"
              >
                <Pencil className="w-3 h-3" />
                Edit Vision
              </button>
            )}
            {isModerator && isEditing && (
              <>
                <button
                  onClick={() => setIsEditing(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all"
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 bg-primary/20 text-primary text-xs font-medium hover:bg-primary/30 transition-all"
                >
                  <Check className="w-3 h-3" />
                  Save Edits
                </button>
              </>
            )}
            {isModerator && !isEditing && (
              <button
                onClick={onRegenerate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 transition-all"
              >
                <RotateCcw className="w-3 h-3" />
                Regenerate
              </button>
            )}
            {isModerator && (
              <button
                onClick={onContinue}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-700 text-xs font-medium hover:bg-sky-500/25 transition-all"
              >
                Continue to Action
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Vision content */}
      <div className="p-6">
        {visionSynthesisLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">Synthesising {visionLabel.toLowerCase()}…</p>
              <p className="text-xs text-muted-foreground mt-1">Analysing all context and vision inputs{sessionTopic ? ` for "${sessionTopic}"` : ""}</p>
            </div>
          </div>
        ) : isEditing ? (
          <div className="max-w-4xl mx-auto">
            <div className="mb-3 p-3 rounded-xl border border-primary/30 bg-primary/5">
              <p className="text-xs text-primary/80">You are editing the {visionLabel.toLowerCase()}. Your changes will be saved to the session and used in the Final Report.</p>
            </div>
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full min-h-[400px] bg-background/60 border border-primary/30 rounded-xl p-4 text-sm text-foreground leading-relaxed font-mono resize-y focus:outline-none focus:border-primary/60 transition-colors"
              placeholder={`Edit the ${visionLabel.toLowerCase()}…`}
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setIsEditing(false)} className="px-4 py-2 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all">Cancel</button>
              <button onClick={handleSaveEdit} className="px-4 py-2 rounded-lg border border-primary/40 bg-primary/20 text-primary text-xs font-medium hover:bg-primary/30 transition-all flex items-center gap-1.5">
                <Check className="w-3 h-3" />
                Save Edits
              </button>
            </div>
          </div>
        ) : visionSynthesisText ? (
          <div className="max-w-4xl mx-auto">
            <VisionRenderer content={visionSynthesisText} />
            <div className="mt-6 p-4 rounded-xl border border-border/30 bg-muted/20">
              <p className="text-xs text-muted-foreground text-center">
                This {visionLabel.toLowerCase()} is synthesised from your team's inputs. Discuss, refine, and align before proceeding to the action phase.
              </p>
            </div>
            {/* CTA to view Execution Synthesis if available */}
            {executionSynthesisText && onViewExecution && (
              <div className="mt-4 p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-sky-700">{actionLabel} ready</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Your action synthesis has been generated. View it to continue to the Final Report.</p>
                </div>
                <button onClick={onViewExecution} className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-700 text-xs font-medium hover:bg-sky-500/25 transition-all shrink-0">
                  View {actionLabel}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
            <Sparkles className="w-10 h-10 opacity-20" />
            <p className="text-sm">{visionLabel} not yet generated.</p>
            <p className="text-xs opacity-60">Complete the context and vision sections, then click "Synthesise Vision" to generate.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── AI Insight Panel (right side, auto-generated) ────────────────────────────

function AIInsightPanel({
  sectionId,
  aiInsight,
  aiInsightLoading,
  aiInsightError,
  sessionId,
  isModerator,
  isEditing,
  editDraft,
  onEditDraftChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  hasEdits,
  onRetry,
}: {
  sectionId: string;
  aiInsight: string | null;
  aiInsightLoading: boolean;
  aiInsightError?: string | null;
  sessionId: number;
  isModerator?: boolean;
  isEditing?: boolean;
  editDraft?: string;
  onEditDraftChange?: (v: string) => void;
  onStartEdit?: () => void;
  onSaveEdit?: () => void;
  onCancelEdit?: () => void;
  hasEdits?: boolean;
  onRetry?: () => void;
}) {
  const isAudienceSection = sectionId === "target-audience";

  if (aiInsightLoading) {
    return (
      <div className="rounded-xl border border-border/40 bg-card/60 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">AI Research Insight</span>
          <span className="ml-auto text-[10px] text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded-full">Loading…</span>
        </div>
        <div className="flex items-center gap-2 py-6 justify-center">
          <div className="w-4 h-4 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
          <span className="text-xs text-muted-foreground">Gathering insights…</span>
        </div>
      </div>
    );
  }

  if (aiInsightError) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-amber-600" />
          <span className="text-sm font-semibold text-foreground">AI Research Insight</span>
        </div>
        <p className="text-xs text-muted-foreground mb-4">{aiInsightError}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="text-xs px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!aiInsight) return null;

  // Editing mode: show textarea
  if (isEditing) {
    return (
      <div className="rounded-xl border border-primary/40 bg-card/60 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border/30 bg-card/80">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">AI Research Insight</span>
          <span className="ml-auto text-[10px] text-primary/60 bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">Editing</span>
          <button
            onClick={onSaveEdit}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-primary/20 border border-primary/40 text-primary text-[10px] font-medium hover:bg-primary/30 transition-all"
          >
            <Check className="w-3 h-3" />
            Save
          </button>
          <button
            onClick={onCancelEdit}
            className="flex items-center gap-1 px-2 py-1 rounded-md border border-border/50 text-muted-foreground text-[10px] hover:text-foreground transition-all"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        <div className="p-4">
          <p className="text-[10px] text-muted-foreground/60 mb-2">Edit the AI insight below. Your changes will be used as supplementary context when synthesising the vision.</p>
          <textarea
            value={editDraft ?? ""}
            onChange={(e) => onEditDraftChange?.(e.target.value)}
            className="w-full min-h-[220px] bg-background/60 border border-primary/30 rounded-lg p-3 text-xs text-foreground leading-relaxed font-mono resize-y focus:outline-none focus:border-primary/60 transition-colors"
            placeholder="Edit the AI insight text…"
            autoFocus
          />
        </div>
      </div>
    );
  }

  // For the audience section, attempt to parse persona cards from the AI response
  if (isAudienceSection) {
    return (
      <div className="space-y-3">
        {/* Moderator edit button header */}
        {isModerator && (
          <div className="flex items-center gap-2 px-1">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">AI Research Insight</span>
            <div className="ml-auto flex items-center gap-1">
              {hasEdits && <span className="text-[10px] text-primary/60 bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">Edited</span>}
              <button
                onClick={onStartEdit}
                className="flex items-center gap-1 px-2 py-1 rounded-md border border-border/50 text-muted-foreground text-[10px] hover:text-primary hover:border-primary/40 transition-all"
                title="Edit AI insight before synthesis"
              >
                <Pencil className="w-3 h-3" />
                Edit
              </button>
            </div>
          </div>
        )}
        <AudiencePersonaCards content={aiInsight} />
      </div>
    );
  }

  // For all other sections: parse into structured cards
  return <StructuredInsightCards content={aiInsight} isModerator={isModerator} hasEdits={hasEdits} onStartEdit={onStartEdit} />;
}

// ── Structured Insight Cards (default for all non-audience sections) ────────

function StructuredInsightCards({ content, isModerator, hasEdits, onStartEdit }: { content: string; isModerator?: boolean; hasEdits?: boolean; onStartEdit?: () => void; }) {
  // Card accent colours cycling through a warm palette
  const cardAccents = [
    { border: "border-primary/30", bg: "bg-primary/5", header: "bg-primary/10", title: "text-primary", dot: "bg-primary" },
    { border: "border-sky-500/30", bg: "bg-sky-500/5", header: "bg-sky-500/10", title: "text-sky-700", dot: "bg-sky-400" },
    { border: "border-emerald-500/30", bg: "bg-emerald-500/5", header: "bg-emerald-500/10", title: "text-emerald-700", dot: "bg-emerald-400" },
    { border: "border-rose-500/30", bg: "bg-rose-500/5", header: "bg-rose-500/10", title: "text-rose-300", dot: "bg-rose-400" },
    { border: "border-violet-500/30", bg: "bg-violet-500/5", header: "bg-violet-500/10", title: "text-violet-700", dot: "bg-violet-400" },
  ];

  // Parse markdown into sections split by ## or ### headings
  const lines = content.split("\n");
  const sections: { title: string; body: string }[] = [];
  let introLines: string[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let foundFirst = false;

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      if (foundFirst) {
        sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      } else if (currentBody.length > 0) {
        introLines = [...currentBody];
      }
      currentTitle = headingMatch[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirst = true;
    } else {
      currentBody.push(line);
    }
  }
  if (foundFirst && currentTitle) {
    sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
  } else if (!foundFirst) {
    sections.push({ title: "Research Insight", body: content.trim() });
  }

  // Drop heading-only cards with no body content
  const filledSections = sections.filter(s => s.body.length > 0);

  const intro = introLines.join("\n").trim();

  return (
    <div className="space-y-3">
      {/* Panel header */}
      <div className="flex items-center gap-2 px-1">
        <Sparkles className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">AI Research Insight</span>
        <div className="ml-auto flex items-center gap-1">
          {hasEdits && <span className="text-[10px] text-primary/60 bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">Edited</span>}
          {!hasEdits && <span className="text-[10px] text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded-full">Auto-generated</span>}
          {isModerator && (
            <button
              onClick={onStartEdit}
              className="flex items-center gap-1 px-2 py-1 rounded-md border border-border/50 text-muted-foreground text-[10px] hover:text-primary hover:border-primary/40 transition-all"
              title="Edit AI insight before synthesis"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Intro paragraph if present */}
      {intro && (
        <div className="px-4 py-3 rounded-xl bg-muted/20 border border-border/30 text-xs text-muted-foreground leading-relaxed">
          <Streamdown>{intro}</Streamdown>
        </div>
      )}

      {/* Section cards — two-column grid */}
      <div className="grid grid-cols-2 gap-3">
      {filledSections.map((sec, i) => {
        const accent = cardAccents[i % cardAccents.length];
        const stripBold = (s: string) => s.replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/`([^`]+)`/g, "$1");
        // Render text that may contain markdown links [label](url) as React nodes
        const renderWithLinks = (text: string): React.ReactNode => {
          const parts = text.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
          return parts.map((part, k) => {
            const m = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
            if (m) {
              return (
                <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-primary/70 hover:text-primary underline underline-offset-2 transition-colors"
                  onClick={e => e.stopPropagation()}
                >
                  {m[1]}
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                </a>
              );
            }
            return part;
          });
        };
        // Extract bullet lines; if none found, split sentences as fallback
        const bulletLines = sec.body
          .split("\n")
          .map(l => l.trim())
          .filter(l => /^[-*•]\s/.test(l))
          .map(l => stripBold(l.replace(/^[-*•]\s+/, "")).trim())
          .slice(0, 5);
        const displayLines = bulletLines.length > 0
          ? bulletLines
          : sec.body.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 5).map(stripBold);
        return (
          <div key={i} className={`rounded-xl border ${accent.border} ${accent.bg} overflow-hidden flex flex-col`}>
            <div className={`flex items-center gap-2 px-4 py-2.5 border-b ${accent.border} ${accent.header}`}>
              <div className={`w-2 h-2 rounded-full shrink-0 ${accent.dot}`} />
              <span className={`text-xs font-semibold ${accent.title}`}>{sec.title}</span>
            </div>
            <ul className="p-3 space-y-1.5 flex-1">
              {displayLines.map((line, j) => (
                <li key={j} className="flex items-start gap-2 text-xs text-foreground/80 leading-snug">
                  <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${accent.dot} opacity-70`} />
                  <span>{renderWithLinks(line)}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      </div>
    </div>
  );
}

// -- Summary / Gap Analysis Cards (two-column grid) --

function SummaryCards({ content }: { content: string }) {
  const cardAccents = [
    { border: "border-primary/30", bg: "bg-primary/5", header: "bg-primary/10", title: "text-primary", dot: "bg-primary" },
    { border: "border-emerald-500/30", bg: "bg-emerald-500/5", header: "bg-emerald-500/10", title: "text-emerald-700", dot: "bg-emerald-400" },
    { border: "border-amber-500/30", bg: "bg-amber-500/5", header: "bg-amber-500/10", title: "text-amber-700", dot: "bg-amber-400" },
    { border: "border-rose-500/30", bg: "bg-rose-500/5", header: "bg-rose-500/10", title: "text-rose-300", dot: "bg-rose-400" },
    { border: "border-sky-500/30", bg: "bg-sky-500/5", header: "bg-sky-500/10", title: "text-sky-700", dot: "bg-sky-400" },
  ];

  const lines = content.split("\n");
  const sections: { title: string; body: string }[] = [];
  let introLines: string[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let foundFirst = false;

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      if (foundFirst) {
        sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      } else if (currentBody.length > 0) {
        introLines = [...currentBody];
      }
      currentTitle = headingMatch[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirst = true;
    } else {
      currentBody.push(line);
    }
  }
  if (foundFirst && currentTitle) {
    sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
  } else if (!foundFirst) {
    sections.push({ title: "Summary", body: content.trim() });
  }

  const filledSections = sections.filter(s => s.body.length > 0);
  const intro = introLines.join("\n").trim();

  return (
    <div className="space-y-3">
      {intro && (
        <div className="px-4 py-3 rounded-xl bg-muted/20 border border-border/30 text-xs text-muted-foreground leading-relaxed">
          <Streamdown>{intro}</Streamdown>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {filledSections.map((sec, i) => {
          const accent = cardAccents[i % cardAccents.length];
          return (
            <div key={i} className={`rounded-xl border ${accent.border} ${accent.bg} overflow-hidden flex flex-col`}>
              <div className={`flex items-center gap-2 px-3 py-2.5 border-b ${accent.border} ${accent.header}`}>
                <div className={`w-2 h-2 rounded-full shrink-0 ${accent.dot}`} />
                <span className={`text-xs font-semibold ${accent.title}`}>{sec.title}</span>
              </div>
              <div className="p-3 flex-1">
                <div className="prose prose-xs max-w-none text-xs leading-relaxed">
                  <Streamdown>{sec.body}</Streamdown>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Journal / Magazine Renderer ─────────────────────────────────────────────
// Used for final-output tabs (Vision, Execution Roadmap, Final Report).
// Renders markdown as a flowing editorial document: large serif section headings
// as dividers, prose body text, and no card grid.

function JournalRenderer({ content, accentColor = "primary" }: { content: string; accentColor?: "primary" | "sky" | "emerald" }) {
  const accentMap = {
    primary: { heading: "text-primary", rule: "border-primary/20", badge: "bg-primary/10 border-primary/20 text-primary" },
    sky: { heading: "text-sky-700", rule: "border-sky-500/20", badge: "bg-sky-500/10 border-sky-500/20 text-sky-700" },
    emerald: { heading: "text-emerald-700", rule: "border-emerald-500/20", badge: "bg-emerald-500/10 border-emerald-500/20 text-emerald-700" },
  };
  const accent = accentMap[accentColor];

  // Split into sections by ## headings
  const lines = content.split("\n");
  const sections: { title: string; body: string }[] = [];
  let preamble: string[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let foundFirst = false;

  for (const line of lines) {
    const h = line.match(/^#{1,3}\s+(.+)/);
    if (h) {
      if (foundFirst) {
        sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      } else if (currentBody.length > 0) {
        preamble = [...currentBody];
      }
      currentTitle = h[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirst = true;
    } else {
      currentBody.push(line);
    }
  }
  if (foundFirst && currentTitle) {
    sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
  } else if (!foundFirst) {
    // No headings at all — render as a single prose block
    sections.push({ title: "", body: content.trim() });
  }

  const preambleText = preamble.join("\n").trim();

  return (
    <article className="max-w-3xl mx-auto">
      {/* Preamble / intro */}
      {preambleText && (
        <div className="mb-8 text-sm text-muted-foreground leading-relaxed prose prose-sm max-w-none">
          <Streamdown>{preambleText}</Streamdown>
        </div>
      )}

      {sections.map((sec, i) => (
        <section key={i} className="mb-10">
          {sec.title && (
            <>
              {/* Section divider */}
              <div className="flex items-center gap-4 mb-5">
                <div className={`flex-1 border-t ${accent.rule}`} />
                <span className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${accent.badge}`}>
                  {sec.title}
                </span>
                <div className={`flex-1 border-t ${accent.rule}`} />
              </div>
            </>
          )}
          {sec.body && (
            <div className="prose max-w-none text-sm leading-relaxed
              prose-p:text-foreground/85 prose-p:leading-relaxed
              prose-strong:text-foreground prose-strong:font-semibold
              prose-li:text-foreground/80 prose-li:leading-relaxed prose-li:my-1
              prose-ul:space-y-1 prose-ol:space-y-1
              prose-h3:text-base prose-h3:font-semibold prose-h3:text-foreground prose-h3:mt-5 prose-h3:mb-2
              prose-h4:text-sm prose-h4:font-semibold prose-h4:text-foreground/90 prose-h4:mt-4 prose-h4:mb-1
            ">
              <Streamdown>{sec.body}</Streamdown>
            </div>
          )}
        </section>
      ))}
    </article>
  );
}

// ── Execution Roadmap Renderer ───────────────────────────────────────────────

function RoadmapRenderer({ content }: { content: string }) {
  // Parse sections by ## headings
  const lines = content.split("\n");
  const sections: { title: string; body: string }[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let foundFirst = false;

  for (const line of lines) {
    const h = line.match(/^#{1,3}\s+(.+)/);
    if (h) {
      if (foundFirst) sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      currentTitle = h[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirst = true;
    } else {
      currentBody.push(line);
    }
  }
  if (foundFirst && currentTitle) sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });

  // Strip sections whose body is empty or only separators (e.g. LLM title headings)
  const filledSections = sections.filter(s => s.body.replace(/---/g, "").trim().length > 0);

  const isStage = (title: string) => /stage\s*\d|phase\s*\d|foundation|core product|scale/i.test(title);
  const isStageGroup = (title: string) => /execution stage|execution phase/i.test(title);
  const isRisk = (title: string) => /risk|guardrail|constraint/i.test(title);

  // Group consecutive per-stage sections (when LLM outputs ## Stage 1, ## Stage 2, etc.)
  type RenderGroup =
    | { kind: "stageGrid"; stages: { title: string; body: string }[] }
    | { kind: "single"; sec: { title: string; body: string } };

  const groups: RenderGroup[] = [];
  let stageAccum: { title: string; body: string }[] = [];

  const flushStages = () => {
    if (stageAccum.length > 0) {
      groups.push({ kind: "stageGrid", stages: stageAccum });
      stageAccum = [];
    }
  };

  for (const sec of filledSections) {
    if (isStage(sec.title)) {
      stageAccum.push(sec);
    } else {
      flushStages();
      groups.push({ kind: "single", sec });
    }
  }
  flushStages();

  // ── helpers ──────────────────────────────────────────────────────────────

  function renderInline(text: string) {
    const parts = text.replace(/---/g, "").trim().split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      const m = part.match(/^\*\*(.+)\*\*$/);
      if (m) return <span key={i} className="text-sky-700 font-semibold">{m[1]}</span>;
      return <span key={i}>{part}</span>;
    });
  }

  function renderBullets(body: string) {
    return body.split("\n").map((line, i) => {
      const clean = line.trim();
      if (!clean || clean === "---") return null;
      const m = clean.match(/^[-*\d.]\s+(.+)/);
      const text = m ? m[1] : clean;
      return (
        <li key={i} className="flex items-start gap-2.5">
          <span className="mt-[0.55em] text-sky-600/50 leading-none select-none shrink-0 text-xs">—</span>
          <span className="text-[0.85rem] text-foreground/80 leading-relaxed">{renderInline(text)}</span>
        </li>
      );
    }).filter(Boolean);
  }

  // Parse a stage-group body that contains ### sub-headings
  function parseSubStages(body: string) {
    const blocks: { name: string; items: string[] }[] = [];
    let name = "";
    let items: string[] = [];

    body.split("\n").forEach(line => {
      const clean = line.trim();
      const sub = clean.match(/^###\s+(.+)/) ?? clean.match(/^\*\*(Stage\s+\d[^*]*)\*\*/) ?? clean.match(/^(Stage\s+\d[^:]*:)/i);
      if (sub) {
        if (name) blocks.push({ name, items });
        name = sub[1].replace(/\*\*/g, "").replace(/:$/, "").trim();
        items = [];
      } else if (clean && clean !== "---") {
        const m = clean.match(/^[-*\d.]\s+(.+)/);
        if (m && name) items.push(m[1]);
        else if (!m && name) items.push(clean);
      }
    });
    if (name) blocks.push({ name, items });
    return blocks;
  }

  const stageColors = [
    { border: "border-sky-500/30", label: "text-sky-700", dot: "bg-sky-400" },
    { border: "border-violet-500/30", label: "text-violet-700", dot: "bg-violet-400" },
    { border: "border-emerald-500/30", label: "text-emerald-700", dot: "bg-emerald-400" },
  ];

  function renderStageGrid(stages: { title: string; body: string }[]) {
    // Each stage may be its own section OR all under one section with sub-headings
    const stageCards =
      stages.length === 1
        ? parseSubStages(stages[0].body).map(b => ({ title: b.name, items: b.items }))
        : stages.map(s => ({
            title: s.title,
            items: s.body.split("\n").filter(l => l.trim() && l.trim() !== "---")
              .map(l => l.trim().replace(/^[-*\d.]\s+/, "")),
          }));

    const cols = stageCards.length === 2 ? "grid-cols-2" : "grid-cols-3";

    return (
      <div className={`grid ${cols} gap-3 w-full`}>
        {stageCards.slice(0, 3).map((card, i) => {
          const c = stageColors[i % stageColors.length];
          return (
            <div key={i} className={`rounded-xl border ${c.border} p-4 flex flex-col`}>
              <div className="flex items-center gap-2 mb-3">
                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-background ${c.dot} shrink-0`}>
                  {i + 1}
                </span>
                <span className={`text-xs font-semibold ${c.label} leading-snug`}>{card.title}</span>
              </div>
              <ul className="space-y-2 flex-1">
                {card.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2">
                    <span className={`mt-[0.55em] w-1 h-1 rounded-full ${c.dot} shrink-0`} />
                    <span className="text-[0.8rem] text-foreground/75 leading-relaxed">{renderInline(item)}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    );
  }

  function renderRisks(body: string) {
    const items: string[] = [];
    body.split("\n").forEach(line => {
      const clean = line.trim();
      if (!clean || clean === "---") return;
      const m = clean.match(/^[-*\d.]\s+(.+)/);
      items.push(m ? m[1] : clean);
    });
    return (
      <ul className="space-y-2">
        {items.filter(Boolean).map((item, i) => (
          <li key={i} className="flex items-start gap-3 p-3 rounded-lg border border-border/30 bg-muted/20">
            <span className="mt-0.5 text-amber-600/60 shrink-0 text-xs font-bold">!</span>
            <span className="text-[0.85rem] text-foreground/80 leading-relaxed">{renderInline(item)}</span>
          </li>
        ))}
      </ul>
    );
  }

  function SectionLabel({ title }: { title: string }) {
    return (
      <div className="flex items-center gap-4 mb-4">
        <span className="text-[0.6rem] font-bold uppercase tracking-[0.2em] text-sky-600/60 whitespace-nowrap shrink-0">
          {title}
        </span>
        <div className="flex-1 h-px bg-sky-500/15" />
      </div>
    );
  }

  return (
    <article className="space-y-7">
      {groups.map((group, i) => {
        if (group.kind === "stageGrid") {
          return (
            <section key={i}>
              <SectionLabel title="Execution Stages" />
              {renderStageGrid(group.stages)}
            </section>
          );
        }
        const { sec } = group;
        return (
          <section key={i}>
            <SectionLabel title={sec.title} />
            {isStageGroup(sec.title)
              ? renderStageGrid([sec])
              : isRisk(sec.title)
                ? renderRisks(sec.body)
                : <ul className="space-y-1.5">{renderBullets(sec.body)}</ul>
            }
          </section>
        );
      })}
    </article>
  );
}

// ── Vision Statement Renderer ────────────────────────────────────────────────

function VisionRenderer({ content }: { content: string }) {
  // Parse markdown into sections by ## headings
  const lines = content.split("\n");
  const sections: { title: string; body: string }[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let foundFirst = false;

  for (const line of lines) {
    const h = line.match(/^#{1,3}\s+(.+)/);
    if (h) {
      if (foundFirst) sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      currentTitle = h[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirst = true;
    } else {
      currentBody.push(line);
    }
  }
  if (foundFirst && currentTitle) sections.push({ title: currentTitle, body: currentBody.join("\n").trim() });

  const filledSections = sections.filter(s => s.body.length > 0);

  // Render inline **bold** as gold accent; everything else plain.
  // Strip stray --- separators the LLM sometimes emits.
  function renderInline(text: string) {
    const clean = text.replace(/---/g, "").trim();
    const parts = clean.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      const m = part.match(/^\*\*(.+)\*\*$/);
      if (m) return <span key={i} className="text-primary font-semibold">{m[1]}</span>;
      return <span key={i}>{part}</span>;
    });
  }

  function renderVisionBody(body: string) {
    // Clean stray separators; split into paragraphs
    const clean = body.replace(/---/g, "").trim();
    const paras = clean.split(/\n\n+/).map(p => p.replace(/\n/g, " ").trim()).filter(Boolean);
    return (
      <div className="space-y-4">
        {paras.map((para, i) => (
          <p key={i} className="font-serif text-[1.15rem] leading-[1.85] text-foreground/90 tracking-[0.01em]">
            {renderInline(para)}
          </p>
        ))}
      </div>
    );
  }

  function renderSectionBody(body: string) {
    const bodyLines = body.split("\n");
    const rendered: ReactNode[] = [];
    let listItems: ReactNode[] = [];

    const flushList = () => {
      if (listItems.length > 0) {
        rendered.push(
          <ul key={`ul-${rendered.length}`} className="mt-3 space-y-3">
            {listItems}
          </ul>
        );
        listItems = [];
      }
    };

    bodyLines.forEach((line, i) => {
      const clean = line.trim();
      if (!clean || clean === "---") { flushList(); return; }
      const bullet = clean.match(/^[-*]\s+(.+)/);
      const numbered = clean.match(/^\d+\.\s+(.+)/);
      if (bullet || numbered) {
        const text = (bullet?.[1] ?? numbered?.[1])!;
        listItems.push(
          <li key={i} className="flex items-start gap-3">
            <span className="mt-[0.55em] text-primary/50 leading-none select-none">—</span>
            <span className="text-[0.9rem] text-foreground/80 leading-relaxed">{renderInline(text)}</span>
          </li>
        );
      } else {
        flushList();
        rendered.push(
          <p key={i} className="text-[0.9rem] text-foreground/80 leading-relaxed">
            {renderInline(clean)}
          </p>
        );
      }
    });
    flushList();
    return <div className="space-y-2">{rendered}</div>;
  }

  return (
    <article className="max-w-2xl space-y-10">
      {filledSections.map((sec, i) => {
        const isVision = /vision statement/i.test(sec.title);
        return (
          <section key={i}>
            {/* FT-style section label: small caps + thin rule */}
            <div className="flex items-center gap-4 mb-5">
              <span className="text-[0.6rem] font-bold uppercase tracking-[0.2em] text-muted-foreground/70 whitespace-nowrap shrink-0">
                {sec.title}
              </span>
              <div className="flex-1 h-px bg-border/30" />
            </div>
            {isVision ? renderVisionBody(sec.body) : renderSectionBody(sec.body)}
          </section>
        );
      })}
    </article>
  );
}

// ── Audience Persona Cards ───────────────────────────────────────────────────

function AudiencePersonaCards({ content }: { content: string }) {
  // Split the AI content into sections — try to detect persona blocks
  // Personas are typically separated by "###" or "**Persona" or numbered headers
  const personaColors = [
    { bg: "bg-violet-500/10", border: "border-violet-500/30", accent: "text-violet-700", dot: "bg-violet-400" },
    { bg: "bg-sky-500/10", border: "border-sky-500/30", accent: "text-sky-700", dot: "bg-sky-400" },
    { bg: "bg-emerald-500/10", border: "border-emerald-500/30", accent: "text-emerald-700", dot: "bg-emerald-400" },
    { bg: "bg-amber-500/10", border: "border-amber-500/30", accent: "text-amber-700", dot: "bg-amber-400" },
  ];

  // Try to split by markdown headings (### or ## or **Name**)
  const lines = content.split("\n");
  const personaBlocks: { title: string; body: string }[] = [];
  let currentTitle = "";
  let currentBody: string[] = [];
  let introBlock = "";
  let foundFirstPersona = false;

  for (const line of lines) {
    const headingMatch = line.match(/^#{2,3}\s+(.+)/) || line.match(/^\*\*([^*]+Persona[^*]*)\*\*/i) || line.match(/^(\d+\.\s+\*\*[^*]+\*\*)/);
    if (headingMatch) {
      if (currentTitle) {
        personaBlocks.push({ title: currentTitle, body: currentBody.join("\n").trim() });
      } else if (currentBody.length > 0 && !foundFirstPersona) {
        introBlock = currentBody.join("\n").trim();
      }
      currentTitle = headingMatch[1].replace(/\*\*/g, "").trim();
      currentBody = [];
      foundFirstPersona = true;
    } else {
      currentBody.push(line);
    }
  }
  if (currentTitle) {
    personaBlocks.push({ title: currentTitle, body: currentBody.join("\n").trim() });
  } else if (!foundFirstPersona) {
    introBlock = currentBody.join("\n").trim();
  }

  // If we couldn't parse distinct personas, fall back to single card
  if (personaBlocks.length === 0) {
    return (
      <div className="rounded-xl border border-border/40 bg-card/60 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border/30 bg-card/80">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Target Audience Research</span>
        </div>
        <div className="p-4">
          <div className="prose prose-sm max-w-none text-xs leading-relaxed">
            <Streamdown>{content}</Streamdown>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Section header */}
      <div className="flex items-center gap-2 px-1">
        <Sparkles className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">Target Audience Research</span>
        <span className="ml-auto text-[10px] text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded-full">Auto-generated</span>
      </div>

      {/* Intro block if present */}
      {introBlock && (
        <div className="px-4 py-3 rounded-xl bg-muted/20 border border-border/30 text-xs text-muted-foreground leading-relaxed">
          <Streamdown>{introBlock}</Streamdown>
        </div>
      )}

      {/* Persona cards */}
      {personaBlocks.map((persona, i) => {
        const colors = personaColors[i % personaColors.length];
        return (
          <div key={i} className={`rounded-xl border ${colors.border} ${colors.bg} overflow-hidden`}>
            <div className={`flex items-center gap-2 px-4 py-2.5 border-b ${colors.border} bg-black/10`}>
              <div className={`w-2 h-2 rounded-full ${colors.dot}`} />
              <span className={`text-xs font-semibold ${colors.accent}`}>{persona.title}</span>
            </div>
            <div className="p-3">
              <div className="prose prose-xs max-w-none text-xs leading-relaxed">
                <Streamdown>{persona.body}</Streamdown>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Free-form AI query input at bottom of right panel ───────────────────────

function AIPanelInput({ sessionId, currentSection }: { sessionId: number; currentSection: string }) {
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "ai"; text: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const aiQuery = trpc.ai.query.useMutation({
    onSuccess: (data) => setMessages((prev) => [...prev, { role: "ai", text: data.response }]),
    onError: (e) => setMessages((prev) => [...prev, { role: "ai", text: `Error: ${e.message}` }]),
  });

  useEffect(() => { setMessages([]); setQuery(""); }, [currentSection]);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = () => {
    if (!query.trim()) return;
    const q = query.trim();
    setQuery("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    aiQuery.mutate({ sessionId, section: currentSection, query: q });
  };

  return (
    <div className="border-t border-border/30 bg-card/40 shrink-0">
      {/* Conversation thread (if any) */}
      {messages.length > 0 && (
        <div className="max-h-48 overflow-y-auto p-3 space-y-2 border-b border-border/20">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary/20 border border-primary/30 text-foreground"
                  : "bg-muted/50 border border-border/40 text-muted-foreground"
              }`}>
                {msg.role === "ai" ? <Streamdown>{msg.text}</Streamdown> : msg.text}
              </div>
            </div>
          ))}
          {aiQuery.isPending && (
            <div className="flex justify-start">
              <div className="bg-muted/50 border border-border/40 rounded-xl px-3 py-2 flex items-center gap-2">
                <div className="w-3 h-3 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
                <span className="text-xs text-muted-foreground">Thinking…</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      )}
      <div className="flex gap-2 p-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Ask a follow-up question…"
          className="flex-1 bg-muted/30 border border-border/40 rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/40 transition-colors"
        />
        <button
          onClick={handleSend}
          disabled={!query.trim() || aiQuery.isPending}
          className="px-3 py-2 rounded-lg bg-primary/20 border border-primary/30 text-primary text-xs font-medium hover:bg-primary/30 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          Ask
        </button>
      </div>
    </div>
  );
}

// ── Execution Synthesis Tab Page ─────────────────────────────────────────────

function ExecutionTabPage({
  executionSynthesisLoading,
  executionSynthesisText,
  isModerator,
  sessionTopic,
  sessionGoalType,
  onBack,
  onRegenerate,
  onGenerateFinalReport,
  onSaveExecutionEdit,
}: {
  executionSynthesisLoading: boolean;
  executionSynthesisText: string | null;
  isModerator: boolean;
  sessionTopic?: string | null;
  sessionGoalType?: string | null;
  onBack: () => void;
  onRegenerate: () => void;
  onGenerateFinalReport: () => void;
  onSaveExecutionEdit: (text: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const actionLabel = deriveActionLabel(sessionGoalType);
  const actionPageTitle = buildPageTitle(sessionTopic, actionLabel);

  const handleStartEdit = () => {
    setEditDraft(executionSynthesisText ?? "");
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    if (editDraft.trim()) {
      onSaveExecutionEdit(editDraft.trim());
    }
    setIsEditing(false);
  };

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
              <MapIcon className="w-4 h-4 text-sky-600" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-600/60">Action Synthesis</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full border bg-sky-500/10 border-sky-500/30 text-sky-700">Part 2 Output</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground leading-snug">
                {actionPageTitle}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                AI-synthesised from your team's action inputs. Covers scope, key elements, stages, guardrails, and risks.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground hover:border-border/80 transition-all"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Vision
            </button>
            {isModerator && executionSynthesisText && !isEditing && (
              <button
                onClick={handleStartEdit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-sky-700 hover:border-sky-500/40 transition-all"
              >
                <Pencil className="w-3 h-3" />
                Edit {actionLabel}
              </button>
            )}
            {isModerator && isEditing && (
              <>
                <button
                  onClick={() => setIsEditing(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all"
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 text-sky-700 text-xs font-medium hover:bg-sky-500/30 transition-all"
                >
                  <Check className="w-3 h-3" />
                  Save Edits
                </button>
              </>
            )}
            {isModerator && !isEditing && (
              <button
                onClick={onRegenerate}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-700 text-xs font-medium hover:bg-sky-500/20 transition-all"
              >
                <RotateCcw className="w-3 h-3" />
                Regenerate
              </button>
            )}
            {isModerator && executionSynthesisText && !isEditing && (
              <button
                onClick={onGenerateFinalReport}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 text-xs font-medium hover:bg-emerald-500/25 transition-all"
              >
                <FileText className="w-3.5 h-3.5" />
                Generate Final Report
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {executionSynthesisLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-10 h-10 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">Synthesising {actionLabel.toLowerCase()}…</p>
              <p className="text-xs text-muted-foreground mt-1">Analysing all action inputs{sessionTopic ? ` for "${sessionTopic}"` : ""}</p>
            </div>
          </div>
        ) : isEditing ? (
          <div className="max-w-4xl mx-auto">
            <div className="mb-3 p-3 rounded-xl border border-sky-500/30 bg-sky-500/5">
              <p className="text-xs text-sky-700/80">You are editing the {actionLabel.toLowerCase()}. Your changes will be saved and used in the Final Report.</p>
            </div>
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full min-h-[500px] bg-background/60 border border-sky-500/30 rounded-xl p-4 text-sm text-foreground leading-relaxed font-mono resize-y focus:outline-none focus:border-sky-500/60 transition-colors"
              placeholder={`Edit the ${actionLabel.toLowerCase()}…`}
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setIsEditing(false)} className="px-4 py-2 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all">Cancel</button>
              <button onClick={handleSaveEdit} className="px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-500/20 text-sky-700 text-xs font-medium hover:bg-sky-500/30 transition-all flex items-center gap-1.5">
                <Check className="w-3 h-3" />
                Save Edits
              </button>
            </div>
          </div>
        ) : executionSynthesisText ? (
          <div className="max-w-4xl mx-auto">
            <RoadmapRenderer content={executionSynthesisText} />
            <div className="mt-6 p-4 rounded-xl border border-border/30 bg-muted/20">
              <p className="text-xs text-muted-foreground text-center">
                This {actionLabel.toLowerCase()} is synthesised from your team's inputs. Review, discuss, and refine before generating the Final Report.
              </p>
            </div>
            <div className="mt-4 p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-emerald-700">Ready for Final Report</p>
                <p className="text-xs text-muted-foreground mt-0.5">Generate the Final Report combining your vision and {actionLabel.toLowerCase()}.</p>
              </div>
              <button
                onClick={onGenerateFinalReport}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 text-xs font-medium hover:bg-emerald-500/25 transition-all shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                Generate Final Report
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
            <MapIcon className="w-10 h-10 opacity-20" />
            <p className="text-sm">{actionLabel} not yet generated.</p>
            <p className="text-xs opacity-60">Complete the action sections and click "Synthesise Action" to generate.</p>
            {isModerator && (
              <button
                onClick={onRegenerate}
                className="mt-2 flex items-center gap-1.5 px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-700 text-xs font-medium hover:bg-sky-500/25 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Synthesise {actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Final Report Tab Page ─────────────────────────────────────────────────────

function FinalReportTabPage({
  finalReportText,
  finalReportLoading,
  visionSynthesisText,
  executionSynthesisText,
  slideDecks,
  slideDeckLoading,
  isModerator,
  onBack,
  onRegenerate,
  onGenerateSlides,
}: {
  finalReportText: string | null;
  finalReportLoading: boolean;
  visionSynthesisText: string | null;
  executionSynthesisText: string | null;
  slideDecks: string | null;
  slideDeckLoading: boolean;
  isModerator: boolean;
  onBack: () => void;
  onRegenerate: () => void;
  onGenerateSlides: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const [localReportText, setLocalReportText] = useState<string | null>(finalReportText);

  // Sync when parent updates finalReportText (e.g. after generation)
  useEffect(() => { setLocalReportText(finalReportText); }, [finalReportText]);

  const handleStartEdit = () => {
    setEditDraft(localReportText ?? "");
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    if (editDraft.trim()) setLocalReportText(editDraft.trim());
    setIsEditing(false);
  };

  const handlePrint = async () => {
    if (!localReportText) return;

    // Build a standalone print document with the full report content.
    // We cannot rely on window.print() because the app uses overflow:hidden
    // flex containers that clip scrollable content — the browser only captures
    // what is visible in the viewport. Instead we open a new window with a
    // clean document, inject the rendered HTML, and trigger print there.
    const sessionTitle = document.title || "Final Report";
    const now = new Date().toLocaleDateString("en-GB", {
      year: "numeric", month: "long", day: "numeric",
    });

    // Convert markdown to HTML using the marked library for reliable output.
    // We post-process ## headings to use the section-divider style.
    const { marked } = await import("marked");
    const rawHtml = await marked.parse(localReportText, { gfm: true, breaks: true });
    // Replace <h2>...</h2> with the pill-badge section divider
    const bodyHtml = rawHtml.replace(
      /<h2>(.*?)<\/h2>/gi,
      '<div class="section-divider"><hr/><span>$1</span><hr/></div>',
    );

    const printHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${sessionTitle}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 20mm 18mm 20mm 18mm;
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      background: #ffffff;
      color: #111111;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 11pt;
      line-height: 1.65;
    }
    .report-wrapper {
      max-width: 680px;
      margin: 0 auto;
    }
    /* Header */
    .report-header {
      border-bottom: 2px solid #111111;
      padding-bottom: 12pt;
      margin-bottom: 24pt;
    }
    .report-header h1 {
      font-size: 24pt;
      font-weight: 700;
      color: #111111;
      margin-bottom: 4pt;
      font-family: Georgia, serif;
    }
    .report-header .meta {
      font-size: 9pt;
      color: #666666;
      font-family: Arial, sans-serif;
    }
    /* Headings */
    h1 { font-size: 20pt; font-weight: 700; color: #111111; margin: 20pt 0 8pt; page-break-after: avoid; }
    h2 { font-size: 15pt; font-weight: 600; color: #222222; margin: 18pt 0 6pt; page-break-after: avoid; }
    h3 { font-size: 12pt; font-weight: 600; color: #333333; margin: 14pt 0 4pt; page-break-after: avoid; }
    h4 { font-size: 11pt; font-weight: 600; color: #444444; margin: 10pt 0 3pt; page-break-after: avoid; }
    /* Section dividers */
    .section-divider {
      display: flex;
      align-items: center;
      gap: 10pt;
      margin: 20pt 0 12pt;
      page-break-after: avoid;
    }
    .section-divider hr {
      flex: 1;
      border: none;
      border-top: 1px solid #cccccc;
    }
    .section-divider span {
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #555555;
      border: 1px solid #cccccc;
      padding: 2pt 8pt;
      border-radius: 100px;
      white-space: nowrap;
      background: #f5f5f5;
      font-family: Arial, sans-serif;
    }
    /* Body text */
    p { font-size: 11pt; line-height: 1.65; color: #222222; margin-bottom: 8pt; orphans: 3; widows: 3; }
    strong { font-weight: 700; color: #111111; }
    em { font-style: italic; }
    /* Lists */
    ul, ol { margin: 0 0 10pt 18pt; }
    li { font-size: 11pt; line-height: 1.55; color: #222222; margin-bottom: 3pt; }
    /* Page breaks */
    .page-break { page-break-before: always; }
    section { page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="report-wrapper">
    <div class="report-header">
      <h1>${sessionTitle}</h1>
      <p class="meta">Generated on ${now} &nbsp;|&nbsp; Marketing Performance Product Vision Board</p>
    </div>
    ${bodyHtml}
  </div>
  <script>window.onload = function() { window.print(); window.onafterprint = function() { window.close(); }; };<\/script>
</body>
</html>`;

    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (printWindow) {
      printWindow.document.open();
      printWindow.document.write(printHtml);
      printWindow.document.close();
    }
  };

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/60">Final Report</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/30 text-emerald-700">Session Output</span>
              </div>
              <h2 className="font-serif text-xl font-semibold text-foreground leading-snug">
                Workshop Final Report
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                A complete summary of the session including vision statement, execution roadmap, key decisions, and next steps.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground hover:border-border/80 transition-all"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Roadmap
            </button>
            {isModerator && localReportText && !isEditing && (
              <button
                onClick={handleStartEdit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-emerald-700 hover:border-emerald-500/40 transition-all"
              >
                <Pencil className="w-3 h-3" />
                Edit Report
              </button>
            )}
            {isModerator && isEditing && (
              <>
                <button onClick={() => setIsEditing(false)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all">
                  <X className="w-3 h-3" />
                  Cancel
                </button>
                <button onClick={handleSaveEdit} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-700 text-xs font-medium hover:bg-emerald-500/30 transition-all">
                  <Check className="w-3 h-3" />
                  Save Edits
                </button>
              </>
            )}
            {isModerator && !isEditing && (
              <button onClick={onRegenerate} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 text-xs font-medium hover:bg-emerald-500/20 transition-all">
                <RotateCcw className="w-3 h-3" />
                Regenerate
              </button>
            )}
            {localReportText && (
              <button onClick={handlePrint} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all">
                <Download className="w-3 h-3" />
                Export PDF
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {finalReportLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-10 h-10 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">Generating your Final Report…</p>
              <p className="text-xs text-muted-foreground mt-1">Combining vision statement, execution roadmap, and session highlights</p>
            </div>
          </div>
        ) : isEditing ? (
          <div className="max-w-4xl mx-auto">
            <div className="mb-3 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5">
              <p className="text-xs text-emerald-700/80">You are editing the Final Report. Your changes will be used when generating the slide deck.</p>
            </div>
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full min-h-[500px] bg-background/60 border border-emerald-500/30 rounded-xl p-4 text-sm text-foreground leading-relaxed font-mono resize-y focus:outline-none focus:border-emerald-500/60 transition-colors"
              placeholder="Edit the final report…"
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setIsEditing(false)} className="px-4 py-2 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground transition-all">Cancel</button>
              <button onClick={handleSaveEdit} className="px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-700 text-xs font-medium hover:bg-emerald-500/30 transition-all flex items-center gap-1.5">
                <Check className="w-3 h-3" />
                Save Edits
              </button>
            </div>
          </div>
        ) : localReportText ? (
          <div className="max-w-4xl mx-auto">
            {/* Report content */}
            <JournalRenderer content={localReportText} accentColor="emerald" />

            {/* Slide deck CTA */}
            {/* Slide deck CTA */}
            <div className="mt-8 p-5 rounded-xl border border-primary/20 bg-primary/5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                  <Presentation className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Slide Deck</p>
                  <p className="text-xs text-muted-foreground">
                    {slideDecks ? "HTML presentation ready — opens in a new tab" : "Generate an animated HTML presentation from this report"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {slideDecks && (
                  <button
                    onClick={() => {
                      const blob = new Blob([slideDecks], { type: "text/html" });
                      const url = URL.createObjectURL(blob);
                      window.open(url, "_blank");
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all shadow-sm"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    Open Slides
                  </button>
                )}
                {slideDeckLoading ? (
                  <div className="flex items-center gap-2 px-4 py-2">
                    <div className="w-3.5 h-3.5 border-2 border-primary/40 border-t-primary rounded-full animate-spin" />
                    <span className="text-xs text-muted-foreground">Generating via Felo…</span>
                  </div>
                ) : (
                  <button
                    onClick={onGenerateSlides}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {slideDecks ? "Regenerate" : "Generate"}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
            <FileText className="w-10 h-10 opacity-20" />
            <p className="text-sm">Final Report not yet generated.</p>
            <p className="text-xs opacity-60">Generate the Execution Roadmap first, then click "Generate Final Report".</p>
            {isModerator && (
              <button
                onClick={onRegenerate}
                className="mt-2 flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 text-xs font-medium hover:bg-emerald-500/25 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Final Report
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

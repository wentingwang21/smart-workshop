import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { GOAL_TYPES, normaliseSection } from "@/lib/session";
import type { NormalisedSection } from "@/lib/session";
import {
  Sparkles, Users, Clock, Zap, ArrowRight, Eye, EyeOff,
  ChevronLeft, Pencil, Trash2, Check, X, Plus, Loader2, Copy, CheckCircle2,
} from "lucide-react";

const PHASE_COLORS: Record<string, string> = {
  context: "bg-sky-500/10 border-sky-500/30 text-sky-400",
  vision:  "bg-violet-500/10 border-violet-500/30 text-violet-400",
  action:  "bg-emerald-500/10 border-emerald-500/30 text-emerald-400",
};

// ─── Create wizard ────────────────────────────────────────────────────────────

type WizardStep = "topic" | "sections" | "details" | "ready";

function CreateWizard({ onBack }: { onBack: () => void }) {
  const [, navigate] = useLocation();
  const [step, setStep] = useState<WizardStep>("topic");
  const [createdSession, setCreatedSession] = useState<{ id: number; code: string } | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [passwordCopied, setPasswordCopied] = useState(false);

  // Step 1: topic
  const [topic, setTopic] = useState("");
  const [goalType, setGoalType] = useState<string>("product-strategy");
  const [customGoal, setCustomGoal] = useState("");

  // Step 2: sections (preview + edit)
  const [sections, setSections] = useState<NormalisedSection[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<NormalisedSection>>({});

  // Step 3: session details
  const [sessionTitle, setSessionTitle] = useState("");
  const [moderatorName, setModeratorName] = useState("");
  const [sessionPassword, setSessionPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const generateSections = trpc.session.generateSections.useMutation({
    onSuccess: (data) => {
      const normalised = (data as unknown[]).map((s) => normaliseSection(s as Parameters<typeof normaliseSection>[0]));
      setSections(normalised);
      setStep("sections");
    },
    onError: (e) => toast.error("Section generation failed: " + e.message),
  });

  const createSession = trpc.session.create.useMutation({
    onSuccess: (session) => {
      if (session) {
        setCreatedSession({ id: session.id, code: session.code });
        setStep("ready");
      }
    },
    onError: (e) => toast.error(e.message),
  });

  const effectiveGoalType = goalType === "custom" ? customGoal : goalType;

  const copyCode = () => {
    if (!createdSession) return;
    navigator.clipboard.writeText(createdSession.code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  const copyPassword = () => {
    navigator.clipboard.writeText(sessionPassword);
    setPasswordCopied(true);
    setTimeout(() => setPasswordCopied(false), 2000);
  };

  // ── Step 4: Session ready — share code ─────────────────────────────────────
  if (step === "ready" && createdSession) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">Session created!</h2>
            <p className="text-xs text-muted-foreground">Share the code and password with your team before you start.</p>
          </div>
        </div>

        {/* Session code */}
        <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Session Code</p>
          <div className="flex items-center gap-3">
            <span className="font-mono text-3xl font-bold tracking-[0.25em] text-foreground">{createdSession.code}</span>
            <button
              onClick={copyCode}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                codeCopied
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              {codeCopied ? <><CheckCircle2 className="w-3.5 h-3.5" />Copied!</> : <><Copy className="w-3.5 h-3.5" />Copy</>}
            </button>
          </div>
        </div>

        {/* Password reminder */}
        <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Session Password</p>
          <div className="flex items-center gap-3">
            <span className="font-mono text-base text-foreground">{sessionPassword}</span>
            <button
              onClick={copyPassword}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                passwordCopied
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              {passwordCopied ? <><CheckCircle2 className="w-3.5 h-3.5" />Copied!</> : <><Copy className="w-3.5 h-3.5" />Copy</>}
            </button>
          </div>
        </div>

        <Button
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11"
          onClick={() => navigate(`/session/${createdSession.id}`)}
        >
          <Sparkles className="w-4 h-4 mr-2" />
          Enter Session as Moderator
        </Button>
      </div>
    );
  }

  // ── Step 1: Topic ──────────────────────────────────────────────────────────
  if (step === "topic") {
    return (
      <div className="space-y-6">
        <button onClick={onBack} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-3.5 h-3.5" /> Back
        </button>

        <div>
          <h2 className="text-base font-semibold text-foreground mb-1">What's the session about?</h2>
          <p className="text-xs text-muted-foreground mb-4">AI will generate a tailored workshop structure based on your topic.</p>
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Topic</label>
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Describe your session topic..."
            className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3 block">Session goal</label>
          <div className="grid grid-cols-2 gap-2">
            {GOAL_TYPES.map((gt) => (
              <button
                key={gt.id}
                onClick={() => setGoalType(gt.id)}
                className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-all ${
                  goalType === gt.id
                    ? "border-primary/60 bg-primary/10 text-foreground"
                    : "border-border/50 bg-muted/30 text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                <div className="font-medium mb-0.5">{gt.label}</div>
                <div className="text-[10px] opacity-70 leading-snug">{gt.description}</div>
              </button>
            ))}
          </div>
          {goalType === "custom" && (
            <Input
              value={customGoal}
              onChange={(e) => setCustomGoal(e.target.value)}
              placeholder="Describe your session goal..."
              className="mt-2 bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 text-sm"
            />
          )}
        </div>

        <Button
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11"
          disabled={!topic.trim() || (goalType === "custom" && !customGoal.trim()) || generateSections.isPending}
          onClick={() => generateSections.mutate({ topic: topic.trim(), goalType: effectiveGoalType })}
        >
          {generateSections.isPending ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Designing your workshop…</>
          ) : (
            <><Sparkles className="w-4 h-4 mr-2" />Generate Workshop Structure</>
          )}
        </Button>
      </div>
    );
  }

  // ── Step 2: Section preview + edit ────────────────────────────────────────
  if (step === "sections") {
    const phases = ["context", "vision", "action"] as const;

    const saveEdit = (idx: number) => {
      setSections((prev) => prev.map((s, i) => i === idx ? { ...s, ...editDraft } : s));
      setEditingIdx(null);
      setEditDraft({});
    };

    const removeSection = (idx: number) => {
      setSections((prev) => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, rank: i })));
    };

    return (
      <div className="space-y-5">
        <button onClick={() => setStep("topic")} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="w-3.5 h-3.5" /> Back
        </button>

        <div>
          <h2 className="text-base font-semibold text-foreground mb-0.5">Your workshop structure</h2>
          <p className="text-xs text-muted-foreground">Edit any section before creating the session.</p>
        </div>

        <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
          {phases.map((phase) => {
            const phaseSections = sections.filter((s) => s.phase === phase);
            if (phaseSections.length === 0) return null;
            const phaseLabel = phaseSections[0]?.phaseLabel ?? phase;
            return (
              <div key={phase}>
                <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider mb-2 ${PHASE_COLORS[phase]}`}>
                  {phaseLabel}
                </div>
                <div className="space-y-2">
                  {phaseSections.map((sec) => {
                    const globalIdx = sections.findIndex((s) => s.sectionId === sec.sectionId);
                    const isEditing = editingIdx === globalIdx;
                    return (
                      <div key={sec.sectionId} className="rounded-xl border border-border/50 bg-muted/20 overflow-hidden">
                        {isEditing ? (
                          <div className="p-3 space-y-2">
                            <Input
                              value={editDraft.label ?? sec.label}
                              onChange={(e) => setEditDraft((d) => ({ ...d, label: e.target.value }))}
                              placeholder="Section name"
                              className="bg-background border-border/60 text-foreground text-sm h-8"
                            />
                            <Input
                              value={editDraft.question ?? sec.question}
                              onChange={(e) => setEditDraft((d) => ({ ...d, question: e.target.value }))}
                              placeholder="Key question"
                              className="bg-background border-border/60 text-foreground text-xs h-8"
                            />
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground shrink-0">Minutes:</span>
                              <Input
                                type="number"
                                value={editDraft.minutes ?? sec.minutes}
                                onChange={(e) => setEditDraft((d) => ({ ...d, minutes: Number(e.target.value) }))}
                                className="bg-background border-border/60 text-foreground text-xs h-7 w-16"
                              />
                              <div className="flex gap-1 ml-auto">
                                <button onClick={() => saveEdit(globalIdx)} className="w-7 h-7 rounded-lg border border-primary/40 bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors">
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => { setEditingIdx(null); setEditDraft({}); }} className="w-7 h-7 rounded-lg border border-border/50 text-muted-foreground flex items-center justify-center hover:text-foreground transition-colors">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3 p-3">
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold text-foreground">{sec.label}</div>
                              <div className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">{sec.question}</div>
                              <div className="text-[10px] text-muted-foreground/50 mt-1">{sec.minutes} min</div>
                            </div>
                            <div className="flex gap-1 shrink-0">
                              <button onClick={() => { setEditingIdx(globalIdx); setEditDraft({}); }} className="w-6 h-6 rounded-md border border-border/50 text-muted-foreground flex items-center justify-center hover:text-primary hover:border-primary/40 transition-colors">
                                <Pencil className="w-3 h-3" />
                              </button>
                              {sections.length > 3 && (
                                <button onClick={() => removeSection(globalIdx)} className="w-6 h-6 rounded-md border border-border/50 text-muted-foreground flex items-center justify-center hover:text-rose-400 hover:border-rose-400/40 transition-colors">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <Button
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11"
          onClick={() => {
            setSessionTitle(topic);
            setStep("details");
          }}
        >
          <ArrowRight className="w-4 h-4 mr-2" />
          Continue to Session Details
        </Button>
      </div>
    );
  }

  // ── Step 3: Session details ────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      <button onClick={() => setStep("sections")} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
        <ChevronLeft className="w-3.5 h-3.5" /> Back
      </button>

      <div>
        <h2 className="text-base font-semibold text-foreground mb-1">Session details</h2>
        <p className="text-xs text-muted-foreground">{sections.length} sections · {sections.reduce((s, sec) => s + sec.minutes, 0)} min total</p>
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Your Name</label>
        <Input value={moderatorName} onChange={(e) => setModeratorName(e.target.value)} placeholder="e.g. Alex Chen" className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50" />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Session Title</label>
        <Input value={sessionTitle} onChange={(e) => setSessionTitle(e.target.value)} placeholder="e.g. Q3 Offsite Planning" className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50" />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Session Password</label>
        <div className="relative">
          <Input
            type={showPassword ? "text" : "password"}
            value={sessionPassword}
            onChange={(e) => setSessionPassword(e.target.value)}
            placeholder="Share this with your team"
            className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 pr-10"
          />
          <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-1.5">Share this password with your team so they can join.</p>
      </div>

      <Button
        className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11"
        disabled={!sessionTitle.trim() || !moderatorName.trim() || !sessionPassword.trim() || createSession.isPending}
        onClick={() => createSession.mutate({
          title: sessionTitle,
          password: sessionPassword,
          moderatorName,
          topic: topic.trim(),
          goalType: effectiveGoalType,
          sections: sections.map((s) => ({
            phase: s.phase,
            phaseLabel: s.phaseLabel,
            sectionId: s.sectionId,
            label: s.label,
            shortLabel: s.shortLabel,
            question: s.question,
            tagline: s.tagline,
            minutes: s.minutes,
            rank: s.rank,
            aiPrompt: null,
            aiSeedQuestion: s.aiSeedQuestion,
          })),
        })}
      >
        {createSession.isPending ? (
          <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating session…</>
        ) : (
          <><Sparkles className="w-4 h-4 mr-2" />Start as Moderator</>
        )}
      </Button>
      <p className="text-xs text-muted-foreground text-center">A session code will be generated for you to share with your team</p>
    </div>
  );
}

// ─── Main Home page ───────────────────────────────────────────────────────────

export default function Home() {
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState<"create" | "join">("join");
  const [showWizard, setShowWizard] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [guestName, setGuestName] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [showJoinPassword, setShowJoinPassword] = useState(false);

  const joinAsGuest = trpc.session.joinAsGuest.useMutation({
    onSuccess: (data) => navigate(`/session/${data.sessionId}`),
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen bg-background overflow-hidden relative">
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: `radial-gradient(circle at 1px 1px, #574879 1px, transparent 0)`, backgroundSize: "40px 40px" }} />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-primary/5 blur-3xl pointer-events-none" />

      <header className="relative z-10 border-b border-border/40 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <span className="text-lg font-semibold text-foreground">VisionBoard</span>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-6 py-16">
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-medium mb-6">
            <Sparkles className="w-3 h-3" />
            AI-Powered Workshop Facilitator
          </div>
          <h1 className="text-5xl md:text-6xl font-semibold text-foreground mb-6 leading-tight tracking-tight">
            From raw ideas to
            <br />
            <span style={{ background: "linear-gradient(135deg, #574879, #9E8EC0)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
              aligned vision
            </span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Structured collaborative sessions for any topic — product strategy, project planning, team decisions, retrospectives — with AI-generated sections and live research assistance.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3 mb-16">
          {[
            { icon: Clock, label: "Structured timed flow" },
            { icon: Users, label: "Real-time collaboration" },
            { icon: Zap, label: "AI research assistant" },
            { icon: Sparkles, label: "Works for any topic" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-2 px-4 py-2 rounded-full bg-card border border-border/60 text-sm text-muted-foreground">
              <Icon className="w-3.5 h-3.5 text-primary" />
              {label}
            </div>
          ))}
        </div>

        <div className="max-w-lg mx-auto">
          <div className="rounded-2xl border border-border/60 bg-card shadow-2xl overflow-hidden">
            <div className="flex border-b border-border/60">
              {(["join", "create"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => { setActiveTab(tab); setShowWizard(false); }}
                  className={`flex-1 py-3.5 text-sm font-medium transition-colors ${activeTab === tab ? "text-foreground bg-card border-b-2 border-primary" : "text-muted-foreground bg-muted/50 hover:text-foreground hover:bg-muted/70"}`}
                >
                  {tab === "join" ? "Join Session" : "Create Session"}
                </button>
              ))}
            </div>

            <div className="p-8">
              {activeTab === "join" ? (
                <div className="space-y-5">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Your Name</label>
                    <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="e.g. Alex Chen" className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Session Code</label>
                    <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC123" maxLength={8} className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 text-center text-2xl tracking-[0.5em] font-mono uppercase" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 block">Session Password</label>
                    <div className="relative">
                      <Input type={showJoinPassword ? "text" : "password"} value={joinPassword} onChange={(e) => setJoinPassword(e.target.value)} placeholder="Enter session password" className="bg-muted/50 border-border/60 text-foreground placeholder:text-muted-foreground/50 focus:border-primary/50 pr-10" />
                      <button type="button" onClick={() => setShowJoinPassword(!showJoinPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        {showJoinPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11" onClick={() => joinAsGuest.mutate({ code: joinCode, guestName, password: joinPassword })} disabled={joinAsGuest.isPending || joinCode.length < 4 || !guestName.trim() || !joinPassword.trim()}>
                    {joinAsGuest.isPending ? <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin mr-2" /> : <Users className="w-4 h-4 mr-2" />}
                    Join Session
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">No account required — just your name, the session code, and password from your moderator.</p>
                </div>
              ) : showWizard ? (
                <CreateWizard onBack={() => setShowWizard(false)} />
              ) : (
                <div className="space-y-5">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Tell the AI your topic and goal — it designs a tailored workshop structure in seconds. You can preview and edit every section before starting.
                  </p>
                  <div className="space-y-2">
                    {[
                      { phase: "Context", color: "text-sky-400", desc: "3 sections to map the landscape" },
                      { phase: "Vision",  color: "text-violet-400", desc: "1 section to define success" },
                      { phase: "Action",  color: "text-emerald-400", desc: "3 sections to plan execution" },
                    ].map(({ phase, color, desc }) => (
                      <div key={phase} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-muted/20 border border-border/30">
                        <span className={`text-xs font-semibold w-16 shrink-0 ${color}`}>{phase}</span>
                        <span className="text-xs text-muted-foreground">{desc}</span>
                      </div>
                    ))}
                  </div>
                  <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-medium h-11" onClick={() => setShowWizard(true)}>
                    <Sparkles className="w-4 h-4 mr-2" />
                    Design My Workshop
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

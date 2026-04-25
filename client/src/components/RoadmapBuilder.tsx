import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Trash2, Edit3, Check, X } from "lucide-react";

interface RoadmapBuilderProps {
  sessionId: number;
  isLocked: boolean;
}

type Effort = "low" | "medium" | "high";
type Impact = "low" | "medium" | "high";
type Tag = "feature" | "infra" | "research" | "gtm";

const TAG_STYLES: Record<Tag, { label: string; color: string; bg: string }> = {
  feature: { label: "Feature", color: "text-sky-400", bg: "bg-sky-400/15" },
  infra: { label: "Infra", color: "text-violet-400", bg: "bg-violet-400/15" },
  research: { label: "Research", color: "text-amber-400", bg: "bg-amber-400/15" },
  gtm: { label: "GTM", color: "text-emerald-400", bg: "bg-emerald-400/15" },
};

const QUADRANTS = [
  { effort: "low" as Effort, impact: "high" as Impact, label: "Quick Wins", color: "text-emerald-400", border: "border-emerald-500/25", bg: "bg-emerald-500/5", icon: "⚡" },
  { effort: "high" as Effort, impact: "high" as Impact, label: "Big Bets", color: "text-amber-400", border: "border-amber-500/25", bg: "bg-amber-500/5", icon: "🎯" },
  { effort: "low" as Effort, impact: "low" as Impact, label: "Fill-ins", color: "text-muted-foreground", border: "border-border/30", bg: "bg-card/20", icon: "📋" },
  { effort: "high" as Effort, impact: "low" as Impact, label: "Avoid / Defer", color: "text-rose-400", border: "border-rose-500/25", bg: "bg-rose-500/5", icon: "⏸" },
];

export default function RoadmapBuilder({ sessionId, isLocked }: RoadmapBuilderProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newEffort, setNewEffort] = useState<Effort>("medium");
  const [newImpact, setNewImpact] = useState<Impact>("medium");
  const [newTag, setNewTag] = useState<Tag>("feature");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editData, setEditData] = useState<{ title: string; description: string; effort: Effort; impact: Impact; tag: Tag } | null>(null);

  const utils = trpc.useUtils();

  const { data: items = [] } = trpc.roadmap.list.useQuery(
    { sessionId },
    { refetchInterval: 2500 },
  );

  const createItem = trpc.roadmap.create.useMutation({
    onSuccess: () => {
      setShowAddForm(false);
      setNewTitle("");
      setNewDesc("");
      utils.roadmap.list.invalidate({ sessionId });
    },
    onError: (e) => toast.error(e.message),
  });

  const updateItem = trpc.roadmap.update.useMutation({
    onSuccess: () => {
      setEditingId(null);
      setEditData(null);
      utils.roadmap.list.invalidate({ sessionId });
    },
  });

  const deleteItem = trpc.roadmap.delete.useMutation({
    onSuccess: () => utils.roadmap.list.invalidate({ sessionId }),
  });

  const handleAdd = () => {
    if (!newTitle.trim()) return;
    createItem.mutate({
      sessionId,
      title: newTitle.trim(),
      description: newDesc.trim() || undefined,
      effort: newEffort,
      impact: newImpact,
      tag: newTag,
    });
  };

  const getItemsForQuadrant = (effort: Effort, impact: Impact) =>
    items.filter((i) => i.effort === effort && i.impact === impact);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif text-lg font-semibold text-foreground">MVP Roadmap</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Prioritize features by effort vs. impact for your first build phase
          </p>
        </div>
        {!isLocked && (
          <Button
            size="sm"
            onClick={() => setShowAddForm(!showAddForm)}
            className="bg-primary/15 border border-primary/30 text-primary hover:bg-primary/25"
            variant="outline"
          >
            {showAddForm ? <X className="w-4 h-4 mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
            {showAddForm ? "Cancel" : "Add Item"}
          </Button>
        )}
      </div>

      {/* Add form */}
      {showAddForm && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 space-y-4">
          <h4 className="text-sm font-semibold text-primary">New Roadmap Item</h4>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Feature or initiative title..."
                className="bg-muted/30 border-border/50 text-foreground placeholder:text-muted-foreground/40"
                autoFocus
              />
            </div>
            <div className="col-span-2">
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description (optional)..."
                className="bg-muted/30 border-border/50 text-foreground placeholder:text-muted-foreground/40 resize-none min-h-[50px] text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Effort</label>
              <div className="flex gap-2">
                {(["low", "medium", "high"] as Effort[]).map((e) => (
                  <button
                    key={e}
                    onClick={() => setNewEffort(e)}
                    className={`flex-1 py-1.5 text-xs rounded-lg border capitalize transition-all ${
                      newEffort === e
                        ? "border-primary/50 bg-primary/20 text-primary"
                        : "border-border/40 text-muted-foreground hover:border-border/70"
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Impact</label>
              <div className="flex gap-2">
                {(["low", "medium", "high"] as Impact[]).map((i) => (
                  <button
                    key={i}
                    onClick={() => setNewImpact(i)}
                    className={`flex-1 py-1.5 text-xs rounded-lg border capitalize transition-all ${
                      newImpact === i
                        ? "border-primary/50 bg-primary/20 text-primary"
                        : "border-border/40 text-muted-foreground hover:border-border/70"
                    }`}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>
            <div className="col-span-2">
              <label className="text-xs text-muted-foreground mb-1.5 block">Tag</label>
              <div className="flex gap-2">
                {(Object.keys(TAG_STYLES) as Tag[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setNewTag(t)}
                    className={`px-3 py-1 text-xs rounded-full border transition-all ${
                      newTag === t
                        ? `${TAG_STYLES[t].bg} ${TAG_STYLES[t].color} border-current/30`
                        : "border-border/40 text-muted-foreground hover:border-border/70"
                    }`}
                  >
                    {TAG_STYLES[t].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Button
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleAdd}
            disabled={!newTitle.trim() || createItem.isPending}
          >
            <Plus className="w-4 h-4 mr-2" />
            Add to Roadmap
          </Button>
        </div>
      )}

      {/* Axis labels */}
      <div className="relative">
        <div className="absolute -left-4 top-1/2 -translate-y-1/2 -rotate-90 text-xs text-muted-foreground/50 whitespace-nowrap">
          ← Low Impact · High Impact →
        </div>
        <div className="text-center text-xs text-muted-foreground/50 mb-2">
          ← Low Effort · High Effort →
        </div>

        {/* 2x2 Grid */}
        <div className="grid grid-cols-2 gap-3 ml-4">
          {QUADRANTS.map((q) => {
            const qItems = getItemsForQuadrant(q.effort, q.impact);
            return (
              <div
                key={`${q.effort}-${q.impact}`}
                className={`rounded-xl border ${q.border} ${q.bg} min-h-[180px] flex flex-col`}
              >
                <div className={`flex items-center gap-2 px-4 py-2.5 border-b ${q.border}`}>
                  <span>{q.icon}</span>
                  <span className={`text-xs font-semibold ${q.color}`}>{q.label}</span>
                  <span className="text-xs text-muted-foreground ml-auto">
                    {q.effort === "low" ? "Low" : "High"} effort ·{" "}
                    {q.impact === "high" ? "High" : "Low"} impact
                  </span>
                </div>
                <div className="flex-1 p-3 space-y-2 overflow-y-auto custom-scrollbar">
                  {qItems.length === 0 && (
                    <p className="text-xs text-muted-foreground/30 text-center py-4">No items</p>
                  )}
                  {qItems.map((item) => {
                    const tag = TAG_STYLES[item.tag as Tag];
                    const isEditingThis = editingId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-border/40 bg-background/30 p-3 group"
                      >
                        {isEditingThis && editData ? (
                          <div className="space-y-2">
                            <Input
                              value={editData.title}
                              onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                              className="bg-background/60 border-border/50 text-foreground text-xs h-7"
                            />
                            <div className="flex gap-1">
                              {(["low", "medium", "high"] as Effort[]).map((e) => (
                                <button
                                  key={e}
                                  onClick={() => setEditData({ ...editData, effort: e })}
                                  className={`flex-1 text-[10px] py-0.5 rounded border capitalize ${
                                    editData.effort === e
                                      ? "border-primary/50 bg-primary/20 text-primary"
                                      : "border-border/40 text-muted-foreground"
                                  }`}
                                >
                                  {e}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-1">
                              {(["low", "medium", "high"] as Impact[]).map((i) => (
                                <button
                                  key={i}
                                  onClick={() => setEditData({ ...editData, impact: i })}
                                  className={`flex-1 text-[10px] py-0.5 rounded border capitalize ${
                                    editData.impact === i
                                      ? "border-primary/50 bg-primary/20 text-primary"
                                      : "border-border/40 text-muted-foreground"
                                  }`}
                                >
                                  {i}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-1">
                              <button
                                onClick={() =>
                                  updateItem.mutate({
                                    id: item.id,
                                    title: editData.title,
                                    effort: editData.effort,
                                    impact: editData.impact,
                                    tag: editData.tag,
                                  })
                                }
                                className="flex items-center gap-1 text-xs bg-primary/20 text-primary hover:bg-primary/30 px-2 py-0.5 rounded"
                              >
                                <Check className="w-3 h-3" /> Save
                              </button>
                              <button
                                onClick={() => { setEditingId(null); setEditData(null); }}
                                className="text-xs text-muted-foreground px-2 py-0.5 rounded"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-medium text-foreground leading-snug">{item.title}</p>
                              {!isLocked && (
                                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                  <button
                                    onClick={() => {
                                      setEditingId(item.id);
                                      setEditData({
                                        title: item.title,
                                        description: item.description ?? "",
                                        effort: item.effort as Effort,
                                        impact: item.impact as Impact,
                                        tag: item.tag as Tag,
                                      });
                                    }}
                                    className="text-muted-foreground hover:text-foreground"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => deleteItem.mutate({ id: item.id })}
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                            <div className="mt-2">
                              <span className={`text-[10px] px-2 py-0.5 rounded-full ${tag.bg} ${tag.color}`}>
                                {tag.label}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary */}
      {items.length > 0 && (
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t border-border/40">
          <span>{items.length} total items</span>
          {(Object.keys(TAG_STYLES) as Tag[]).map((t) => {
            const count = items.filter((i) => i.tag === t).length;
            if (count === 0) return null;
            return (
              <span key={t} className={`${TAG_STYLES[t].color}`}>
                {count} {TAG_STYLES[t].label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

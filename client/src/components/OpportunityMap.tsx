import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Trash2, Edit3, Check, X } from "lucide-react";

interface OpportunityMapProps {
  sessionId: number;
  isLocked: boolean;
}

type ItemType = "problem" | "persona" | "opportunity";

const LANES: { type: ItemType; label: string; color: string; bg: string; border: string; icon: string }[] = [
  {
    type: "problem",
    label: "Problems",
    color: "text-rose-400",
    bg: "bg-rose-500/8",
    border: "border-rose-500/25",
    icon: "⚡",
  },
  {
    type: "persona",
    label: "Personas",
    color: "text-sky-400",
    bg: "bg-sky-500/8",
    border: "border-sky-500/25",
    icon: "👤",
  },
  {
    type: "opportunity",
    label: "Opportunities",
    color: "text-emerald-400",
    bg: "bg-emerald-500/8",
    border: "border-emerald-500/25",
    icon: "✨",
  },
];

interface EditState {
  id: number;
  title: string;
  description: string;
}

export default function OpportunityMap({ sessionId, isLocked }: OpportunityMapProps) {
  const [adding, setAdding] = useState<ItemType | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [editing, setEditing] = useState<EditState | null>(null);

  const utils = trpc.useUtils();

  const { data: items = [] } = trpc.opportunity.list.useQuery(
    { sessionId },
    { refetchInterval: 2500 },
  );

  const createItem = trpc.opportunity.create.useMutation({
    onSuccess: () => {
      setAdding(null);
      setNewTitle("");
      setNewDesc("");
      utils.opportunity.list.invalidate({ sessionId });
    },
    onError: (e) => toast.error(e.message),
  });

  const updateItem = trpc.opportunity.update.useMutation({
    onSuccess: () => {
      setEditing(null);
      utils.opportunity.list.invalidate({ sessionId });
    },
  });

  const deleteItem = trpc.opportunity.delete.useMutation({
    onSuccess: () => utils.opportunity.list.invalidate({ sessionId }),
  });

  const handleAdd = (type: ItemType) => {
    if (!newTitle.trim()) return;
    createItem.mutate({ sessionId, type, title: newTitle.trim(), description: newDesc.trim() || undefined });
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-serif text-lg font-semibold text-foreground">Problem & Opportunity Map</h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Map identified problems, target personas, and opportunity areas across three lanes
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {LANES.map((lane) => {
          const laneItems = items.filter((i) => i.type === lane.type);
          const isAdding = adding === lane.type;

          return (
            <div
              key={lane.type}
              className={`rounded-xl border ${lane.border} ${lane.bg} flex flex-col min-h-[320px]`}
            >
              {/* Lane header */}
              <div className={`flex items-center justify-between px-4 py-3 border-b ${lane.border}`}>
                <div className="flex items-center gap-2">
                  <span className="text-base">{lane.icon}</span>
                  <span className={`text-sm font-semibold ${lane.color}`}>{lane.label}</span>
                  <span className="text-xs text-muted-foreground bg-background/30 px-1.5 py-0.5 rounded-full">
                    {laneItems.length}
                  </span>
                </div>
                {!isLocked && (
                  <button
                    onClick={() => {
                      setAdding(isAdding ? null : lane.type);
                      setNewTitle("");
                      setNewDesc("");
                    }}
                    className={`${lane.color} opacity-70 hover:opacity-100 transition-opacity`}
                  >
                    {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                )}
              </div>

              {/* Add form */}
              {isAdding && (
                <div className="p-3 border-b border-border/30 space-y-2">
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Title..."
                    className="bg-background/40 border-border/50 text-foreground placeholder:text-muted-foreground/40 text-xs h-8"
                    autoFocus
                  />
                  <Textarea
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Description (optional)..."
                    className="bg-background/40 border-border/50 text-foreground placeholder:text-muted-foreground/40 text-xs resize-none min-h-[50px]"
                  />
                  <Button
                    size="sm"
                    className="w-full h-7 text-xs bg-primary text-primary-foreground hover:bg-primary/90"
                    onClick={() => handleAdd(lane.type)}
                    disabled={!newTitle.trim() || createItem.isPending}
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    Add {lane.label.slice(0, -1)}
                  </Button>
                </div>
              )}

              {/* Items */}
              <div className="flex-1 p-3 space-y-2 overflow-y-auto custom-scrollbar">
                {laneItems.length === 0 && !isAdding && (
                  <div className="text-center py-8 text-muted-foreground/30 text-xs">
                    {isLocked ? "No items yet" : `Click + to add a ${lane.label.toLowerCase().slice(0, -1)}`}
                  </div>
                )}

                {laneItems.map((item) => {
                  const isEditingThis = editing?.id === item.id;

                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-border/40 bg-background/30 p-3 group"
                    >
                      {isEditingThis ? (
                        <div className="space-y-2">
                          <Input
                            value={editing.title}
                            onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                            className="bg-background/60 border-border/50 text-foreground text-xs h-7"
                          />
                          <Textarea
                            value={editing.description}
                            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                            className="bg-background/60 border-border/50 text-foreground text-xs resize-none min-h-[40px]"
                          />
                          <div className="flex gap-1">
                            <button
                              onClick={() =>
                                updateItem.mutate({
                                  id: item.id,
                                  title: editing.title,
                                  description: editing.description,
                                })
                              }
                              className="flex items-center gap-1 text-xs bg-primary/20 text-primary hover:bg-primary/30 px-2 py-0.5 rounded"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                            <button
                              onClick={() => setEditing(null)}
                              className="text-xs text-muted-foreground hover:text-foreground px-2 py-0.5 rounded"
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
                                  onClick={() =>
                                    setEditing({
                                      id: item.id,
                                      title: item.title,
                                      description: item.description ?? "",
                                    })
                                  }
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
  );
}

import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Sparkles, Check, Edit3, RefreshCw } from "lucide-react";

interface VisionBuilderProps {
  sessionId: number;
  isLocked: boolean;
}

const FIELDS = [
  { key: "forWho", label: "For who", placeholder: "e.g. Marketing analysts and growth teams at mid-market B2B companies", hint: "Your primary target user" },
  { key: "theProblem", label: "Who struggle with", placeholder: "e.g. fragmented marketing data, poor attribution, and slow insight delivery", hint: "The core pain or problem" },
  { key: "ourProduct", label: "Our product is", placeholder: "e.g. an AI-native marketing performance data platform", hint: "What you're building" },
  { key: "thatProvides", label: "That provides", placeholder: "e.g. real-time unified attribution, automated insight generation, and predictive campaign analytics", hint: "The key value delivered" },
  { key: "unlike", label: "Unlike", placeholder: "e.g. Tableau, Looker, or Triple Whale", hint: "Main alternatives or competitors" },
  { key: "ourAdvantage", label: "We uniquely", placeholder: "e.g. combine deep data science expertise with AI-first architecture to deliver insights 10x faster", hint: "Your unique differentiator" },
] as const;

type FieldKey = (typeof FIELDS)[number]["key"];

export default function VisionBuilder({ sessionId, isLocked }: VisionBuilderProps) {
  const [editingField, setEditingField] = useState<FieldKey | null>(null);
  const [localValues, setLocalValues] = useState<Partial<Record<FieldKey, string>>>({});
  const [editingFinal, setEditingFinal] = useState(false);
  const [finalDraft, setFinalDraft] = useState("");

  const utils = trpc.useUtils();

  const { data: vision } = trpc.vision.get.useQuery(
    { sessionId },
    { refetchInterval: 3000 },
  );

  const updateVision = trpc.vision.update.useMutation({
    onSuccess: () => {
      setEditingField(null);
      setEditingFinal(false);
      utils.vision.get.invalidate({ sessionId });
    },
    onError: (e) => toast.error(e.message),
  });

  // Sync local values from server
  useEffect(() => {
    if (vision) {
      const vals: Partial<Record<FieldKey, string>> = {};
      for (const f of FIELDS) {
        vals[f.key] = ((vision as unknown) as Record<string, string | null | undefined>)[f.key] ?? "";
      }
      setLocalValues(vals);
      if (vision.finalStatement) setFinalDraft(vision.finalStatement);
    }
  }, [vision]);

  const handleSaveField = (key: FieldKey) => {
    updateVision.mutate({ sessionId, [key]: localValues[key] ?? "" });
  };

  const generateFinalStatement = () => {
    const v = localValues;
    const parts = [
      v.forWho && `For **${v.forWho}**`,
      v.theProblem && `who struggle with ${v.theProblem},`,
      v.ourProduct && `**${v.ourProduct}**`,
      v.thatProvides && `provides ${v.thatProvides}.`,
      v.unlike && `Unlike ${v.unlike},`,
      v.ourAdvantage && `we uniquely ${v.ourAdvantage}.`,
    ].filter(Boolean);
    const statement = parts.join(" ");
    setFinalDraft(statement);
    setEditingFinal(true);
  };

  const allFilled = FIELDS.every((f) => localValues[f.key]?.trim());

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif text-lg font-semibold text-foreground">Vision Statement Builder</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Fill in each component to build your product vision using the Geoffrey Moore template
          </p>
        </div>
        {vision?.updatedByName && (
          <span className="text-xs text-muted-foreground">
            Last edited by <span className="text-primary">{vision.updatedByName}</span>
          </span>
        )}
      </div>

      {/* Template fields */}
      <div className="space-y-3">
        {FIELDS.map((field) => {
          const value = localValues[field.key] ?? "";
          const isEditing = editingField === field.key;
          const isFilled = value.trim().length > 0;

          return (
            <div
              key={field.key}
              className={`rounded-xl border transition-all ${
                isEditing
                  ? "border-primary/50 bg-card shadow-lg shadow-primary/5"
                  : isFilled
                    ? "border-border/60 bg-card/70"
                    : "border-border/40 bg-card/30"
              }`}
            >
              <div className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isFilled
                          ? "bg-primary/20 border-primary/40"
                          : "border-border/60"
                      }`}
                    >
                      {isFilled && <Check className="w-3 h-3 text-primary" />}
                    </div>
                    <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                      {field.label}
                    </span>
                  </div>
                  {!isLocked && !isEditing && (
                    <button
                      onClick={() => setEditingField(field.key)}
                      className="text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2">
                    <Textarea
                      value={value}
                      onChange={(e) =>
                        setLocalValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="resize-none bg-muted/30 border-border/50 text-foreground placeholder:text-muted-foreground/40 text-sm min-h-[60px]"
                      autoFocus
                    />
                    <p className="text-xs text-muted-foreground">{field.hint}</p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="bg-primary text-primary-foreground hover:bg-primary/90 h-7 text-xs"
                        onClick={() => handleSaveField(field.key)}
                        disabled={updateVision.isPending}
                      >
                        <Check className="w-3 h-3 mr-1" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={() => setEditingField(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`text-sm leading-relaxed cursor-text ${
                      isFilled ? "text-foreground" : "text-muted-foreground/40 italic"
                    }`}
                    onClick={() => !isLocked && setEditingField(field.key)}
                  >
                    {isFilled ? value : field.placeholder}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Generate final statement */}
      <div className="pt-2">
        <Button
          onClick={generateFinalStatement}
          disabled={!allFilled || isLocked}
          className="w-full bg-primary/15 border border-primary/30 text-primary hover:bg-primary/25 font-medium"
          variant="outline"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          {allFilled ? "Generate Vision Statement" : "Fill all fields to generate"}
        </Button>
      </div>

      {/* Final statement */}
      {(vision?.finalStatement || editingFinal) && (
        <div className="rounded-xl border border-primary/30 bg-primary/8 p-5">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-primary flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Product Vision Statement
            </h4>
            {!isLocked && (
              <div className="flex gap-2">
                <button
                  onClick={() => setEditingFinal(!editingFinal)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" />
                  {editingFinal ? "Preview" : "Edit"}
                </button>
                <button
                  onClick={generateFinalStatement}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Regenerate
                </button>
              </div>
            )}
          </div>

          {editingFinal && !isLocked ? (
            <div className="space-y-3">
              <Textarea
                value={finalDraft}
                onChange={(e) => setFinalDraft(e.target.value)}
                className="resize-none bg-primary/10 border-primary/30 text-foreground text-sm min-h-[100px]"
              />
              <Button
                size="sm"
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => updateVision.mutate({ sessionId, finalStatement: finalDraft })}
                disabled={updateVision.isPending}
              >
                <Check className="w-3.5 h-3.5 mr-1" />
                Save Vision Statement
              </Button>
            </div>
          ) : (
            <blockquote className="text-sm text-foreground leading-relaxed border-l-2 border-primary/50 pl-4 italic">
              {vision?.finalStatement ?? finalDraft}
            </blockquote>
          )}
        </div>
      )}
    </div>
  );
}

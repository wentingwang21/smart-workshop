import { useState, useRef, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { getSectionById } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Streamdown } from "streamdown";
import { toast } from "sonner";
import { Sparkles, Send, ChevronDown, ChevronUp, Lightbulb, X, Bot } from "lucide-react";

interface AIAssistantProps {
  sessionId: number;
  currentSection: string;
  isOpen: boolean;
  onClose: () => void;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export default function AIAssistant({ sessionId, currentSection, isOpen, onClose }: AIAssistantProps) {
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const section = getSectionById(currentSection);

  const { data: suggestions = [] } = trpc.ai.getSuggestions.useQuery({ section: currentSection });

  const queryAI = trpc.ai.query.useMutation({
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.response, timestamp: new Date() },
      ]);
    },
    onError: (e) => toast.error("AI query failed: " + e.message),
  });

  const handleSend = (text?: string) => {
    const q = (text ?? query).trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: "user", content: q, timestamp: new Date() }]);
    setQuery("");
    setShowSuggestions(false);
    queryAI.mutate({ sessionId, section: currentSection, query: q });
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Reset messages when section changes
  const prevSection = useRef(currentSection);
  useEffect(() => {
    if (prevSection.current !== currentSection) {
      prevSection.current = currentSection;
      setMessages([]);
      setShowSuggestions(true);
    }
  }, [currentSection]);

  if (!isOpen) return null;

  return (
    <div className="fixed right-0 top-0 bottom-0 w-96 z-50 flex flex-col border-l border-border/60 bg-[oklch(0.12_0.022_260)] shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">AI Research Assistant</h3>
            <p className="text-xs text-muted-foreground">
              Context: <span className="text-primary">{section?.label ?? currentSection}</span>
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Context badge */}
      <div className="px-5 py-3 border-b border-border/40">
        <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/8 border border-primary/20">
          <Sparkles className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            {section?.tagline?.slice(0, 120) ?? "Ask me anything about this section."}
            {" "}I'm tuned to this section's context.
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">
        {messages.length === 0 && (
          <div className="text-center py-8">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Ask me about competitors, market size, user pain points, or anything relevant to this section.
            </p>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "assistant" && (
              <div className="w-6 h-6 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 mt-1 mr-2">
                <Bot className="w-3 h-3 text-primary" />
              </div>
            )}
            <div
              className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                msg.role === "user"
                  ? "bg-primary/20 border border-primary/30 text-foreground"
                  : "bg-card border border-border/60 text-foreground"
              }`}
            >
              {msg.role === "assistant" ? (
                <div className="prose prose-sm prose-invert max-w-none text-foreground [&_p]:text-foreground [&_li]:text-foreground [&_strong]:text-primary">
                  <Streamdown>{msg.content}</Streamdown>
                </div>
              ) : (
                <p>{msg.content}</p>
              )}
            </div>
          </div>
        ))}

        {queryAI.isPending && (
          <div className="flex justify-start">
            <div className="w-6 h-6 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 mt-1 mr-2">
              <Bot className="w-3 h-3 text-primary" />
            </div>
            <div className="bg-card border border-border/60 rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-muted-foreground">
                <div className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
                <span className="text-xs">Researching...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <div className="px-5 py-3 border-t border-border/40">
          <button
            onClick={() => setShowSuggestions(!showSuggestions)}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full mb-2"
          >
            <Lightbulb className="w-3.5 h-3.5 text-primary" />
            <span>Suggested questions</span>
            {showSuggestions ? (
              <ChevronUp className="w-3 h-3 ml-auto" />
            ) : (
              <ChevronDown className="w-3 h-3 ml-auto" />
            )}
          </button>
          {showSuggestions && (
            <div className="space-y-1.5">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(s)}
                  disabled={queryAI.isPending}
                  className="w-full text-left text-xs px-3 py-2 rounded-lg border border-border/40 bg-card/50 hover:border-primary/30 hover:bg-card text-muted-foreground hover:text-foreground transition-all"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input */}
      <div className="px-5 py-4 border-t border-border/60">
        <div className="flex gap-2 items-end">
          <Textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about competitors, market size, user needs..."
            className="resize-none bg-muted/40 border-border/50 text-foreground placeholder:text-muted-foreground/50 text-sm min-h-[60px] max-h-[120px]"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <Button
            onClick={() => handleSend()}
            disabled={!query.trim() || queryAI.isPending}
            size="sm"
            className="bg-primary text-primary-foreground hover:bg-primary/90 h-10 w-10 p-0 shrink-0"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground/50 mt-2 text-center">
          Shift+Enter for new line · Enter to send
        </p>
      </div>
    </div>
  );
}

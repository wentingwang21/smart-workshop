import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { getNoteColorClasses, NOTE_COLORS } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Pin, PinOff, Trash2, Check, Palette } from "lucide-react";

interface StickyBoardProps {
  sessionId: number;
  section: string;
  isModerator: boolean;
  isLocked: boolean;
}

export default function StickyBoard({ sessionId, section, isModerator, isLocked }: StickyBoardProps) {
  const [newContent, setNewContent] = useState("");
  const [newColor, setNewColor] = useState("amber");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [colorPickerNoteId, setColorPickerNoteId] = useState<number | null>(null);

  const utils = trpc.useUtils();

  const { data: notes = [] } = trpc.notes.list.useQuery(
    { sessionId, section },
    { refetchInterval: 2000 },
  );

  const createNote = trpc.notes.create.useMutation({
    onSuccess: () => {
      setNewContent("");
      utils.notes.list.invalidate({ sessionId, section });
    },
    onError: (e) => toast.error(e.message),
  });

  const updateNote = trpc.notes.update.useMutation({
    onSuccess: () => {
      setEditingId(null);
      setColorPickerNoteId(null);
      utils.notes.list.invalidate({ sessionId, section });
    },
  });

  const deleteNote = trpc.notes.delete.useMutation({
    onSuccess: () => utils.notes.list.invalidate({ sessionId, section }),
  });

  const handleAddNote = () => {
    if (!newContent.trim() || isLocked) return;
    createNote.mutate({ sessionId, section, content: newContent.trim(), color: newColor, posX: 0, posY: 0 });
  };

  const pinnedNotes = notes.filter((n) => n.isPinned);
  const unpinnedNotes = notes.filter((n) => !n.isPinned);
  const sortedNotes = [...pinnedNotes, ...unpinnedNotes];

  return (
    <div className="flex flex-col h-full gap-0" onClick={() => setColorPickerNoteId(null)}>
      {/* Add note bar */}
      {!isLocked && (
        <div className="flex gap-3 items-start p-4 border-b border-border/30 bg-card/60 shrink-0">
          <div className="flex-1">
            <Textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Add a note… (press Enter to submit)"
              className="resize-none bg-background border-border text-foreground placeholder:text-muted-foreground/60 min-h-[56px] text-sm shadow-sm focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAddNote();
                }
              }}
            />
            <div className="flex items-center gap-2 mt-2">
              <span className="text-xs text-muted-foreground">Colour:</span>
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setNewColor(c.id)}
                  className={`w-5 h-5 rounded-full border-2 transition-all ${c.bg.replace("/90", "")} ${
                    newColor === c.id ? "border-white scale-110" : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          </div>
          <Button
            onClick={handleAddNote}
            disabled={!newContent.trim() || createNote.isPending}
            size="sm"
            className="bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 mt-1"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add
          </Button>
        </div>
      )}

      {isLocked && (
        <div className="flex items-center gap-2 mx-4 mt-3 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 text-sm shrink-0">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          This board is locked by the moderator
        </div>
      )}

      {/* Auto-flowing grid of notes — scrollable */}
      <div className="flex-1 overflow-y-auto min-h-0 p-4">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40 py-16">
            <div className="text-4xl mb-3">📝</div>
            <p className="text-sm">No notes yet. Add the first one above.</p>
          </div>
        ) : (
          <>
            {/* Pinned section */}
            {pinnedNotes.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center gap-2 mb-2 text-xs text-primary font-medium">
                  <Pin className="w-3 h-3" />
                  Pinned
                </div>
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
                  {pinnedNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isModerator={isModerator}
                      isLocked={isLocked}
                      isEditing={editingId === note.id}
                      editContent={editContent}
                      isColorPickerOpen={colorPickerNoteId === note.id}
                      onEdit={() => { setEditingId(note.id); setEditContent(note.content); }}
                      onEditChange={setEditContent}
                      onSaveEdit={() => updateNote.mutate({ id: note.id, content: editContent })}
                      onCancelEdit={() => setEditingId(null)}
                      onTogglePin={() => updateNote.mutate({ id: note.id, isPinned: !note.isPinned })}
                      onDelete={() => deleteNote.mutate({ id: note.id })}
                      onToggleColorPicker={(e) => { e.stopPropagation(); setColorPickerNoteId(colorPickerNoteId === note.id ? null : note.id); }}
                      onChangeColor={(color) => updateNote.mutate({ id: note.id, color })}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* All / unpinned notes */}
            {unpinnedNotes.length > 0 && (
              <div>
                {pinnedNotes.length > 0 && (
                  <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground font-medium">
                    All notes
                  </div>
                )}
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
                  {unpinnedNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isModerator={isModerator}
                      isLocked={isLocked}
                      isEditing={editingId === note.id}
                      editContent={editContent}
                      isColorPickerOpen={colorPickerNoteId === note.id}
                      onEdit={() => { setEditingId(note.id); setEditContent(note.content); }}
                      onEditChange={setEditContent}
                      onSaveEdit={() => updateNote.mutate({ id: note.id, content: editContent })}
                      onCancelEdit={() => setEditingId(null)}
                      onTogglePin={() => updateNote.mutate({ id: note.id, isPinned: !note.isPinned })}
                      onDelete={() => deleteNote.mutate({ id: note.id })}
                      onToggleColorPicker={(e) => { e.stopPropagation(); setColorPickerNoteId(colorPickerNoteId === note.id ? null : note.id); }}
                      onChangeColor={(color) => updateNote.mutate({ id: note.id, color })}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-xs text-muted-foreground px-4 py-2 border-t border-border/20 shrink-0">
        <span>{notes.length} note{notes.length !== 1 ? "s" : ""}</span>
        {pinnedNotes.length > 0 && (
          <span className="flex items-center gap-1 text-primary">
            <Pin className="w-3 h-3" />
            {pinnedNotes.length} pinned
          </span>
        )}
      </div>
    </div>
  );
}

// ─── NoteCard sub-component ───────────────────────────────────────────────────

interface NoteCardProps {
  note: {
    id: number;
    content: string;
    color: string | null;
    isPinned: boolean | null;
    authorName: string | null;
  };
  isModerator: boolean;
  isLocked: boolean;
  isEditing: boolean;
  editContent: string;
  isColorPickerOpen: boolean;
  onEdit: () => void;
  onEditChange: (v: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
  onToggleColorPicker: (e: React.MouseEvent) => void;
  onChangeColor: (color: string) => void;
}

function NoteCard({
  note, isModerator, isLocked, isEditing, editContent,
  isColorPickerOpen, onEdit, onEditChange, onSaveEdit, onCancelEdit,
  onTogglePin, onDelete, onToggleColorPicker, onChangeColor,
}: NoteCardProps) {
  const colors = getNoteColorClasses(note.color ?? "amber");

  return (
    <div
      className={`relative rounded-xl shadow-md border ${colors.border} ${colors.bg} ${colors.text} flex flex-col transition-shadow hover:shadow-lg ${
        note.isPinned ? "ring-2 ring-primary/60 shadow-primary/20" : ""
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Pin badge */}
      {note.isPinned && (
        <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-primary flex items-center justify-center shadow-md z-10">
          <Pin className="w-2.5 h-2.5 text-primary-foreground" />
        </div>
      )}

      {/* Content */}
      <div className="px-3 pt-3 pb-1 flex-1">
        {isEditing ? (
          <div>
            <Textarea
              value={editContent}
              onChange={(e) => onEditChange(e.target.value)}
              className="w-full bg-black/10 border-black/20 text-inherit text-xs resize-none min-h-[60px] p-1"
              autoFocus
            />
            <div className="flex gap-1 mt-1.5">
              <button
                onClick={onSaveEdit}
                className="flex items-center gap-1 text-xs bg-black/15 hover:bg-black/25 px-2 py-0.5 rounded"
              >
                <Check className="w-3 h-3" /> Save
              </button>
              <button
                onClick={onCancelEdit}
                className="text-xs bg-black/10 hover:bg-black/20 px-2 py-0.5 rounded"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p
            className="text-xs leading-relaxed cursor-text whitespace-pre-wrap break-words"
            onDoubleClick={() => { if (!isLocked) onEdit(); }}
            title={isLocked ? undefined : "Double-click to edit"}
          >
            {note.content}
          </p>
        )}
      </div>

      {/* Colour picker popover */}
      {isColorPickerOpen && !isLocked && (
        <div className="absolute bottom-full left-0 mb-1 z-50 flex gap-1.5 p-2 rounded-lg bg-popover border border-border shadow-xl">
          {NOTE_COLORS.map((c) => (
            <button
              key={c.id}
              onClick={() => onChangeColor(c.id)}
              className={`w-5 h-5 rounded-full border-2 transition-all ${c.bg.replace("/90", "")} ${
                note.color === c.id ? "border-white scale-110" : "border-transparent opacity-70 hover:opacity-100"
              }`}
              title={c.label}
            />
          ))}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between px-3 pb-2 mt-1">
        <span className="text-[10px] opacity-50 truncate max-w-[80px]">
          {note.authorName ?? "Anonymous"}
        </span>
        {!isLocked && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleColorPicker}
              className="opacity-40 hover:opacity-90 transition-opacity"
              title="Change colour"
            >
              <Palette className="w-3 h-3" />
            </button>
            {isModerator && (
              <button
                onClick={onTogglePin}
                className="opacity-40 hover:opacity-90 transition-opacity"
                title={note.isPinned ? "Unpin" : "Pin"}
              >
                {note.isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
              </button>
            )}
            <button
              onClick={onDelete}
              className="opacity-40 hover:opacity-90 transition-opacity"
              title="Delete"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

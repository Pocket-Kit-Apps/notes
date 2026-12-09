import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  Archive,
  ArchiveRestore,
  Check,
  CheckSquare,
  Palette,
  Pin,
  Tag,
  Trash2,
  Type,
  X,
} from "lucide-react"
import { ChecklistEditor } from "@/components/checklist-editor"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NOTE_COLORS, colorName, colorSwatch, noteChrome } from "@/lib/colors"
import { addChecklistItem, convertNote, nextSortKey, shouldKeep } from "@/lib/notes"
import { retainOverlay } from "@/lib/overlay"
import { cn } from "@/lib/utils"
import { useNotes } from "@/store"
import type { Note } from "@/types"

export function NoteEditor({
  initial,
  isNew,
  onClose,
}: {
  initial: Note
  isNew: boolean
  onClose: () => void
}) {
  const {
    notes,
    upsertNote,
    deleteNote,
    labels,
    createLabel,
    dark,
    trashNote,
    restoreNote,
    archiveNote,
    unarchiveNote,
  } = useNotes()
  const [draft, setDraft] = useState(initial)
  const [pending, setPending] = useState("")
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle")
  const [colorOpen, setColorOpen] = useState(false)
  const [labelOpen, setLabelOpen] = useState(false)
  const [labelDraft, setLabelDraft] = useState("")
  const [confirming, setConfirming] = useState(false)
  const draftRef = useRef(draft)
  const pendingRef = useRef(pending)
  const isNewRef = useRef(isNew)
  const timer = useRef(0)
  const skipPersist = useRef(false)
  const onCloseRef = useRef(onClose)
  draftRef.current = draft
  pendingRef.current = pending
  onCloseRef.current = onClose

  async function persist(note: Note, pendingText: string) {
    if (skipPersist.current) return
    let next = note
    if (pendingText.trim() && next.type === "checklist") {
      next = addChecklistItem(next, pendingText)
      pendingRef.current = ""
      setPending("")
      draftRef.current = next
      setDraft(next)
    }
    if (isNewRef.current && !shouldKeep(next)) {
      await deleteNote(next.id)
      setStatus("saved")
      return
    }
    setStatus("saving")
    await upsertNote(next)
    setStatus("saved")
  }

  function schedule(next: Note) {
    window.clearTimeout(timer.current)
    setStatus("saving")
    timer.current = window.setTimeout(() => {
      void persist(next, pendingRef.current)
    }, 250)
  }

  function replace(next: Note) {
    const updated = { ...next, updatedAt: Date.now() }
    draftRef.current = updated
    setDraft(updated)
    schedule(updated)
  }

  async function flush() {
    if (skipPersist.current) return
    window.clearTimeout(timer.current)
    await persist(draftRef.current, pendingRef.current)
  }

  async function finish(action?: () => Promise<void>) {
    await flush()
    skipPersist.current = true
    if (action) await action()
    onClose()
  }

  useEffect(() => {
    return retainOverlay(() => onCloseRef.current())
  }, [])

  useEffect(() => {
    const flushHidden = () => {
      if (document.visibilityState === "hidden") void persist(draftRef.current, pendingRef.current)
    }
    document.addEventListener("visibilitychange", flushHidden)
    window.addEventListener("pagehide", flushHidden)
    return () => {
      document.removeEventListener("visibilitychange", flushHidden)
      window.removeEventListener("pagehide", flushHidden)
      window.clearTimeout(timer.current)
      if (!skipPersist.current) void persist(draftRef.current, pendingRef.current)
    }
    // Persist the latest draft when the editor closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const chrome = noteChrome(draft.color, dark)

  function requestClose() {
    void finish()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void requestClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-0 left-0 flex h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[min(44rem,calc(100dvh-2rem))] sm:w-full sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border"
        style={{ background: chrome.background, color: chrome.color, borderColor: chrome.borderColor }}
      >
        <DialogTitle className="sr-only">{draft.title.trim() || "Note"}</DialogTitle>
        <DialogDescription className="sr-only">
          Changes save automatically on this device.
        </DialogDescription>
        <div
          className="flex items-center justify-between px-1 pt-[max(0.25rem,env(safe-area-inset-top))]"
          style={{ color: chrome.color }}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label="Close"
            className="text-current"
            onClick={() => void requestClose()}
          >
            <X />
          </Button>
          <span className="text-xs opacity-70" aria-live="polite">
            {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={draft.pinned ? "Unpin" : "Pin"}
            aria-pressed={draft.pinned}
            className="text-current"
            onClick={() => {
              const pinned = !draftRef.current.pinned
              replace({
                ...draftRef.current,
                pinned,
                sortKey: nextSortKey(
                  notes.filter((item) => item.id !== draftRef.current.id),
                  pinned,
                ),
              })
            }}
          >
            <Pin className={cn(draft.pinned && "fill-current")} />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
          <input
            aria-label="Title"
            placeholder="Title"
            value={draft.title}
            autoFocus={isNew}
            className="h-12 w-full bg-transparent text-lg font-medium outline-none placeholder:text-current placeholder:opacity-45"
            onChange={(event) => replace({ ...draftRef.current, title: event.target.value })}
          />
          {draft.type === "text" ? (
            <textarea
              aria-label="Note"
              placeholder="Note"
              value={draft.text}
              rows={8}
              className="field-sizing-content min-h-40 w-full resize-none bg-transparent text-base leading-6 outline-none placeholder:text-current placeholder:opacity-45"
              onChange={(event) => replace({ ...draftRef.current, text: event.target.value })}
            />
          ) : (
            <ChecklistEditor
              note={draft}
              pending={pending}
              onPending={setPending}
              onChange={(next) => replace(next)}
            />
          )}
        </div>
        {colorOpen ? (
          <div className="flex flex-wrap gap-1 px-3 pb-2" role="listbox" aria-label="Note color">
            {NOTE_COLORS.map((color) => {
              const selected = draft.color === color
              return (
                <button
                  key={color}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-label={colorName(color)}
                  className="flex size-11 items-center justify-center"
                  onClick={() => replace({ ...draftRef.current, color })}
                >
                  <span
                    className={cn(
                      "size-7 rounded-full border",
                      selected && "ring-2 ring-current ring-offset-2 ring-offset-transparent",
                    )}
                    style={{
                      background: colorSwatch(color, dark),
                      borderColor: color === "DEFAULT" ? (dark ? "#9aa0a6" : "#dadce0") : "transparent",
                    }}
                  />
                </button>
              )
            })}
          </div>
        ) : null}
        {labelOpen ? (
          <div className="max-h-56 overflow-y-auto border-t px-3 py-2" style={{ borderColor: chrome.borderColor }}>
            {labels.length === 0 ? (
              <p className="px-1 py-2 text-sm opacity-70">No labels yet.</p>
            ) : (
              <ul>
                {labels.map((label) => {
                  const selected = draft.labelIds.includes(label.id)
                  return (
                    <li key={label.id}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        className="flex min-h-12 w-full items-center gap-3 text-left text-base"
                        onClick={() => {
                          const labelIds = selected
                            ? draftRef.current.labelIds.filter((id) => id !== label.id)
                            : [...draftRef.current.labelIds, label.id]
                          replace({ ...draftRef.current, labelIds })
                        }}
                      >
                        <span className="flex size-6 items-center justify-center rounded border border-current">
                          {selected ? <Check className="size-4" /> : null}
                        </span>
                        {label.name}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <form
              className="flex gap-2 pt-2"
              onSubmit={(event) => {
                event.preventDefault()
                const name = labelDraft.trim()
                if (!name) return
                void createLabel(name).then((label) => {
                  if (!label) return
                  if (!draftRef.current.labelIds.includes(label.id)) {
                    replace({ ...draftRef.current, labelIds: [...draftRef.current.labelIds, label.id] })
                  }
                  setLabelDraft("")
                })
              }}
            >
              <Input
                aria-label="New label"
                placeholder="New label"
                value={labelDraft}
                onChange={(event) => setLabelDraft(event.target.value)}
                className="h-12 border-current/30 bg-transparent text-base text-current placeholder:text-current placeholder:opacity-50"
              />
              <Button type="submit" variant="secondary" className="h-12 px-4 text-base">
                Add
              </Button>
            </form>
          </div>
        ) : null}
        <div
          className="flex items-center border-t px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
          style={{ borderColor: chrome.borderColor, color: chrome.color }}
        >
          <IconButton label="Background color" pressed={colorOpen} onClick={() => { setColorOpen((value) => !value); setLabelOpen(false) }}>
            <Palette />
          </IconButton>
          <IconButton label="Labels" pressed={labelOpen} onClick={() => { setLabelOpen((value) => !value); setColorOpen(false) }}>
            <Tag />
          </IconButton>
          <IconButton
            label={draft.type === "text" ? "Checklist" : "Text note"}
            pressed={draft.type === "checklist"}
            onClick={() => replace(convertNote(draftRef.current))}
          >
            {draft.type === "text" ? <CheckSquare /> : <Type />}
          </IconButton>
          {draft.trashed ? (
            <IconButton label="Restore" onClick={() => { void finish(() => restoreNote(draft.id)) }}>
              <ArchiveRestore />
            </IconButton>
          ) : (
            <IconButton
              label={draft.archived ? "Unarchive" : "Archive"}
              onClick={() => {
                const id = draft.id
                const archived = draft.archived
                void finish(() => (archived ? unarchiveNote(id) : archiveNote(id)))
              }}
            >
              {draft.archived ? <ArchiveRestore /> : <Archive />}
            </IconButton>
          )}
          <IconButton label={draft.trashed ? "Delete forever" : "Delete"} onClick={() => setConfirming(true)}>
            <Trash2 />
          </IconButton>
        </div>
        {confirming ? (
          <div className="border-t px-4 py-3" style={{ borderColor: chrome.borderColor }}>
            <p className="text-sm">
              {draft.trashed
                ? "Delete this note forever?"
                : "Move this note to trash? It is deleted after 30 days."}
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="outline" className="h-12 flex-1 text-base" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="h-12 flex-1 text-base"
                onClick={() => {
                  const id = draft.id
                  if (draft.trashed) {
                    skipPersist.current = true
                    window.clearTimeout(timer.current)
                    void deleteNote(id).then(() => onClose())
                    return
                  }
                  void finish(() => trashNote(id))
                }}
              >
                {draft.trashed ? "Delete forever" : "Move to trash"}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function IconButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-touch"
      aria-label={label}
      aria-pressed={pressed}
      className="text-current"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

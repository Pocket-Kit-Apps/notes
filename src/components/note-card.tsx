import type { HTMLAttributes } from "react"
import { Check, GripVertical, Pin } from "lucide-react"
import { cn } from "@/lib/utils"
import { colorName, noteChrome } from "@/lib/colors"
import { checkedItems, trashCountdown, uncheckedItems } from "@/lib/notes"
import type { Label, Note } from "@/types"
import { Button } from "@/components/ui/button"

export function NoteCard({
  note,
  labels,
  dark,
  reorder = false,
  archivedBadge = false,
  trash = false,
  overlay = false,
  dragHandleProps,
  onOpen,
  onTogglePin,
  onToggleItem,
  onFilterLabel,
  onRestore,
  onDeleteForever,
  onUnarchive,
}: {
  note: Note
  labels: Label[]
  dark: boolean
  reorder?: boolean
  archivedBadge?: boolean
  trash?: boolean
  overlay?: boolean
  dragHandleProps?: HTMLAttributes<HTMLButtonElement>
  onOpen: () => void
  onTogglePin: () => void
  onToggleItem: (itemId: string) => void
  onFilterLabel: (labelId: string) => void
  onRestore?: () => void
  onDeleteForever?: () => void
  onUnarchive?: () => void
}) {
  const chrome = noteChrome(note.color, dark)
  const noteLabels = labels.filter((label) => note.labelIds.includes(label.id))
  const openItems = uncheckedItems(note)
  const doneItems = checkedItems(note)
  const shown = openItems.slice(0, 6)
  const hiddenOpen = openItems.length - shown.length
  const title = note.title.trim()

  return (
    <article
      data-note-id={note.id}
      data-color={note.color}
      data-pinned={note.pinned ? "true" : "false"}
      className={cn(
        "relative rounded-lg border shadow-[0_1px_2px_rgba(60,64,67,0.15)]",
        overlay && "shadow-xl",
      )}
      style={{ background: chrome.background, color: chrome.color, borderColor: chrome.borderColor }}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("[data-stop]")) return
        onOpen()
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === "Enter") onOpen()
      }}
    >
      {reorder ? (
        <button
          type="button"
          data-stop
          className="absolute top-0 left-0 z-10 flex size-11 cursor-grab items-center justify-center rounded-full touch-none active:cursor-grabbing"
          aria-label={`Drag to reorder ${title || "untitled note"}`}
          {...dragHandleProps}
          onClick={(event) => event.stopPropagation()}
        >
          <GripVertical className="size-5 opacity-70" />
        </button>
      ) : null}
      {!trash ? (
        <button
          type="button"
          data-stop
          aria-label={note.pinned ? `Unpin ${title || "note"}` : `Pin ${title || "note"}`}
          aria-pressed={note.pinned}
          className="absolute top-0 right-0 z-10 flex size-11 items-center justify-center rounded-full"
          onClick={onTogglePin}
        >
          <Pin className={cn("size-5", note.pinned ? "fill-current opacity-100" : "opacity-45")} />
        </button>
      ) : null}
      <div className={cn("px-3 pb-2", trash ? "pt-3" : "pt-11")}>
        <div>
          <div className="min-w-0">
            {title ? (
              <h2 className="text-base leading-snug font-medium wrap-break-word">{title}</h2>
            ) : null}
            {archivedBadge ? (
              <p className="mt-1 text-xs font-medium tracking-wide uppercase opacity-70">Archived</p>
            ) : null}
            {note.type === "text" ? (
              note.text.trim() ? (
                <p className={cn("note-clamp text-sm leading-5", title && "mt-2")}>{note.text}</p>
              ) : null
            ) : (
              <ul className={cn("space-y-0.5", title && "mt-1")}>
                {shown.map((item) => (
                  <li key={item.id} className="flex items-start">
                    <button
                      type="button"
                      data-stop
                      role="checkbox"
                      aria-checked={false}
                      aria-label={`Check ${item.text || "item"}`}
                      className="flex size-11 shrink-0 items-center justify-center"
                      onClick={() => onToggleItem(item.id)}
                    >
                      <span className="size-5 rounded-full border-2 border-current opacity-70" />
                    </button>
                    <span className="pt-2.5 text-sm leading-5 wrap-break-word">{item.text}</span>
                  </li>
                ))}
                {hiddenOpen > 0 ? (
                  <li className="pl-11 text-sm opacity-70">+ {hiddenOpen} more</li>
                ) : null}
                {doneItems.length > 0 ? (
                  <li className="flex items-center gap-2 py-1 pl-3 text-sm whitespace-nowrap opacity-70">
                    <Check className="size-4 shrink-0" />
                    {doneItems.length} checked
                  </li>
                ) : null}
                {openItems.length === 0 && doneItems.length === 0 ? (
                  <li className="py-2 text-sm opacity-60">Empty checklist</li>
                ) : null}
              </ul>
            )}
            {noteLabels.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1 pb-1">
                {noteLabels.map((label) => (
                  <button
                    key={label.id}
                    type="button"
                    data-stop
                    className="min-h-10 rounded-full bg-black/10 px-3 text-sm dark:bg-white/10"
                    onClick={() => onFilterLabel(label.id)}
                  >
                    {label.name}
                  </button>
                ))}
              </div>
            ) : null}
            {trash && note.trashedAt != null ? (
              <p className="py-1 text-xs opacity-80">{trashCountdown(note.trashedAt)}</p>
            ) : null}
          </div>
        </div>
      </div>
      {trash ? (
        <div className="flex border-t" style={{ borderColor: chrome.borderColor }} data-stop>
          <Button
            type="button"
            variant="ghost"
            className="h-12 flex-1 rounded-none text-base"
            style={{ color: chrome.color }}
            onClick={onRestore}
          >
            Restore
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12 flex-1 rounded-none text-base"
            style={{ color: chrome.color }}
            onClick={onDeleteForever}
          >
            Delete
          </Button>
        </div>
      ) : null}
      {!trash && note.archived && onUnarchive ? (
        <div className="border-t px-2 py-1" style={{ borderColor: chrome.borderColor }} data-stop>
          <Button
            type="button"
            variant="ghost"
            className="h-12 w-full text-base"
            style={{ color: chrome.color }}
            onClick={onUnarchive}
          >
            Unarchive
          </Button>
        </div>
      ) : null}
      <span className="sr-only">{colorName(note.color)} note</span>
    </article>
  )
}

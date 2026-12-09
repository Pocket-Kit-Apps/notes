import { useEffect, useRef, useState } from "react"
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, ChevronDown, ChevronRight, GripVertical } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  addChecklistItem,
  checkedItems,
  insertChecklistItemAfter,
  removeChecklistItem,
  reorderChecklistItems,
  toggleChecklistItem,
  uncheckedItems,
  updateChecklistItemText,
} from "@/lib/notes"
import type { ChecklistItem, Note } from "@/types"

export function ChecklistEditor({
  note,
  onChange,
  pending,
  onPending,
}: {
  note: Note
  onChange: (note: Note) => void
  pending: string
  onPending: (value: string) => void
}) {
  const [focusId, setFocusId] = useState<string | null>(null)
  const open = uncheckedItems(note)
  const done = checkedItems(note)

  function onDragEnd(event: DragEndEvent, checked: boolean) {
    if (!event.over) return
    const active = note.items.find((item) => item.id === String(event.active.id))
    if (!active || active.checked !== checked) return
    const next = reorderChecklistItems(note, String(event.active.id), String(event.over.id))
    if (next) onChange(next)
  }

  function commitPending() {
    const text = pending
    if (!text.trim()) return
    onChange(addChecklistItem(note, text))
    onPending("")
  }

  return (
    <div>
      <ItemList
        items={open}
        focusId={focusId}
        onDragEnd={(event) => onDragEnd(event, false)}
        onToggle={(id) => onChange(toggleChecklistItem(note, id))}
        onText={(id, text) => onChange(updateChecklistItemText(note, id, text))}
        onEnter={(id, text) => {
          if (!text.trim()) return
          const inserted = insertChecklistItemAfter(note, id, "")
          onChange(inserted.note)
          setFocusId(inserted.id)
        }}
        onBackspaceEmpty={(id) => {
          const index = open.findIndex((item) => item.id === id)
          const previous = open[index - 1]
          onChange(removeChecklistItem(note, id))
          setFocusId(previous?.id ?? null)
        }}
        onPasteLines={(id, lines) => {
          let current = updateChecklistItemText(note, id, lines[0] ?? "")
          let focus = id
          for (const line of lines.slice(1)) {
            const inserted = insertChecklistItemAfter(current, focus, line)
            current = inserted.note
            focus = inserted.id
          }
          onChange(current)
          setFocusId(focus)
        }}
      />
      <div className="flex items-center">
        <span className="size-11 shrink-0" />
        <span className="flex size-11 shrink-0 items-center justify-center">
          <span className="size-5 rounded-full border-2 border-current opacity-40" />
        </span>
        <input
          aria-label="List item"
          placeholder="List item"
          value={pending}
          enterKeyHint="next"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-current placeholder:opacity-45"
          onChange={(event) => onPending(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Enter") {
              event.preventDefault()
              commitPending()
            }
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text")
            if (!text.includes("\n")) return
            event.preventDefault()
            const lines = text.split(/\r?\n/).filter((line) => line.trim())
            if (lines.length === 0) return
            let current = note
            for (const line of lines) current = addChecklistItem(current, line)
            onChange(current)
            onPending("")
          }}
        />
      </div>
      {done.length > 0 ? (
        <button
          type="button"
          className="flex min-h-12 items-center gap-2 px-1 text-sm opacity-75"
          aria-expanded={!note.checklistCollapsed}
          onClick={() => onChange({ ...note, checklistCollapsed: !note.checklistCollapsed })}
        >
          {note.checklistCollapsed ? <ChevronRight className="size-5" /> : <ChevronDown className="size-5" />}
          {done.length} checked {done.length === 1 ? "item" : "items"}
        </button>
      ) : null}
      {!note.checklistCollapsed && done.length > 0 ? (
        <ItemList
          items={done}
          focusId={focusId}
          onDragEnd={(event) => onDragEnd(event, true)}
          onToggle={(id) => onChange(toggleChecklistItem(note, id))}
          onText={(id, text) => onChange(updateChecklistItemText(note, id, text))}
          onEnter={(id, text) => {
            if (!text.trim()) return
            const inserted = insertChecklistItemAfter(note, id, "")
            onChange(inserted.note)
            setFocusId(inserted.id)
          }}
          onBackspaceEmpty={(id) => {
            const index = done.findIndex((item) => item.id === id)
            const previous = done[index - 1]
            onChange(removeChecklistItem(note, id))
            setFocusId(previous?.id ?? null)
          }}
          onPasteLines={(id, lines) => {
            let current = updateChecklistItemText(note, id, lines[0] ?? "")
            let focus = id
            for (const line of lines.slice(1)) {
              const inserted = insertChecklistItemAfter(current, focus, line)
              current = inserted.note
              focus = inserted.id
            }
            onChange(current)
            setFocusId(focus)
          }}
        />
      ) : null}
    </div>
  )
}

function ItemList({
  items,
  focusId,
  onDragEnd,
  onToggle,
  onText,
  onEnter,
  onBackspaceEmpty,
  onPasteLines,
}: {
  items: ChecklistItem[]
  focusId: string | null
  onDragEnd: (event: DragEndEvent) => void
  onToggle: (id: string) => void
  onText: (id: string, text: string) => void
  onEnter: (id: string, text: string) => void
  onBackspaceEmpty: (id: string) => void
  onPasteLines: (id: string, lines: string[]) => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )
  if (items.length === 0) return null
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        {items.map((item) => (
          <ChecklistRow
            key={item.id}
            item={item}
            autoFocus={focusId === item.id}
            onToggle={() => onToggle(item.id)}
            onText={(text) => onText(item.id, text)}
            onEnter={() => onEnter(item.id, item.text)}
            onBackspaceEmpty={() => onBackspaceEmpty(item.id)}
            onPasteLines={(lines) => onPasteLines(item.id, lines)}
          />
        ))}
      </SortableContext>
    </DndContext>
  )
}

function ChecklistRow({
  item,
  autoFocus,
  onToggle,
  onText,
  onEnter,
  onBackspaceEmpty,
  onPasteLines,
}: {
  item: ChecklistItem
  autoFocus: boolean
  onToggle: () => void
  onText: (text: string) => void
  onEnter: () => void
  onBackspaceEmpty: () => void
  onPasteLines: (lines: string[]) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])
  return (
    <div
      ref={setNodeRef}
      className={cn("flex items-center", isDragging && "relative z-10 opacity-80")}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="flex size-11 shrink-0 cursor-grab items-center justify-center touch-none active:cursor-grabbing"
        aria-label="Drag to reorder item"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5 opacity-60" />
      </button>
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.checked ? "Uncheck item" : "Check item"}
        className="flex size-11 shrink-0 items-center justify-center"
        onClick={onToggle}
      >
        <span
          className={cn(
            "flex size-5 items-center justify-center rounded-full border-2 border-current",
            item.checked && "bg-current/20",
          )}
        >
          {item.checked ? <Check className="size-3.5" /> : null}
        </span>
      </button>
      <input
        ref={inputRef}
        aria-label="Checklist item"
        value={item.text}
        className={cn(
          "h-12 min-w-0 flex-1 bg-transparent text-base outline-none",
          item.checked && "line-through opacity-60",
        )}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === "Enter") {
            event.preventDefault()
            onEnter()
          } else if (event.key === "Backspace" && item.text === "") {
            event.preventDefault()
            onBackspaceEmpty()
          }
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text")
          if (!text.includes("\n")) return
          event.preventDefault()
          const lines = text.split(/\r?\n/)
          const start = item.text.slice(0, event.currentTarget.selectionStart ?? item.text.length)
          const end = item.text.slice(event.currentTarget.selectionEnd ?? item.text.length)
          lines[0] = `${start}${lines[0] ?? ""}`
          const last = lines.length - 1
          lines[last] = `${lines[last] ?? ""}${end}`
        onPasteLines(lines)
      }}
      />
    </div>
  )
}

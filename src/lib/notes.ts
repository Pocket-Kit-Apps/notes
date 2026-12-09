import { createId } from "@/lib/id"
import type { ChecklistItem, Note, ViewMode } from "@/types"

export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export function arrayMove<T>(items: T[], from: number, to: number): T[] {
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  if (moved === undefined) return items
  next.splice(to, 0, moved)
  return next
}

export function columnCount(width: number, view: ViewMode): number {
  if (view === "list") return 1
  if (width < 720) return 2
  if (width < 1040) return 3
  if (width < 1360) return 4
  return 5
}

export function shouldKeep(note: Note): boolean {
  if (note.title.trim()) return true
  if (note.text.trim()) return true
  if (note.items.some((item) => item.text.trim())) return true
  if (note.labelIds.length > 0) return true
  if (note.pinned) return true
  if (note.color !== "DEFAULT") return true
  return false
}

export function nextSortKey(notes: Note[], pinned: boolean): number {
  const group = notes.filter(
    (note) => note.pinned === pinned && !note.archived && !note.trashed,
  )
  if (group.length === 0) return 0
  return Math.min(...group.map((note) => note.sortKey)) - 1
}

export function blankNote(notes: Note[], partial: Partial<Note> = {}): Note {
  const now = Date.now()
  const pinned = partial.pinned ?? false
  return {
    id: createId(),
    type: "text",
    title: "",
    text: "",
    items: [],
    color: "DEFAULT",
    pinned,
    archived: false,
    trashed: false,
    trashedAt: null,
    labelIds: [],
    sortKey: nextSortKey(notes, pinned),
    createdAt: now,
    updatedAt: now,
    checklistCollapsed: true,
    ...partial,
  }
}

export function isTrashExpired(note: Note, now = Date.now()): boolean {
  return (
    note.trashed &&
    note.trashedAt != null &&
    now - note.trashedAt >= TRASH_RETENTION_MS
  )
}

export function daysLeftInTrash(trashedAt: number, now = Date.now()): number {
  const remain = trashedAt + TRASH_RETENTION_MS - now
  if (remain <= 0) return 0
  return Math.ceil(remain / (24 * 60 * 60 * 1000))
}

export function trashCountdown(trashedAt: number, now = Date.now()): string {
  const days = daysLeftInTrash(trashedAt, now)
  if (days <= 0) return "Deletes today"
  if (days === 1) return "Deletes tomorrow"
  return `Deletes in ${days} days`
}

export function uncheckedItems(note: Note): ChecklistItem[] {
  return note.items
    .filter((item) => !item.checked)
    .sort((a, b) => a.sortKey - b.sortKey)
}

export function checkedItems(note: Note): ChecklistItem[] {
  return note.items
    .filter((item) => item.checked)
    .sort((a, b) => a.sortKey - b.sortKey)
}

export function estimateNoteHeight(note: Note): number {
  let height = 72
  if (note.title.trim()) height += 28 + Math.floor(note.title.length / 22) * 18
  if (note.type === "text") {
    const lines = note.text ? note.text.split("\n").length : 0
    height += Math.min(10, lines) * 20
  } else {
    height += Math.min(6, uncheckedItems(note).length) * 32
    if (checkedItems(note).length > 0) height += 28
  }
  if (note.labelIds.length > 0) height += 44
  return height
}

export function reorderList(
  list: Note[],
  activeId: string,
  overId: string,
): Note[] | null {
  const from = list.findIndex((note) => note.id === activeId)
  const to = list.findIndex((note) => note.id === overId)
  if (from < 0 || to < 0 || from === to) return null
  const active = list[from]
  const over = list[to]
  if (!active || !over || active.pinned !== over.pinned) return null
  const moved = arrayMove(list, from, to)
  const pinned = moved.filter((note) => note.pinned)
  const others = moved.filter((note) => !note.pinned)
  const pinKeys = new Map(pinned.map((note, index) => [note.id, index]))
  const otherKeys = new Map(others.map((note, index) => [note.id, index]))
  return moved.map((note) => ({
    ...note,
    sortKey: (note.pinned ? pinKeys : otherKeys).get(note.id) ?? note.sortKey,
  }))
}

function nextItemSort(items: ChecklistItem[], checked: boolean): number {
  const group = items.filter((item) => item.checked === checked)
  return group.reduce((max, item) => Math.max(max, item.sortKey), -1) + 1
}

export function addChecklistItem(
  note: Note,
  text: string,
  checked = false,
): Note {
  const item: ChecklistItem = {
    id: createId(),
    text,
    checked,
    sortKey: nextItemSort(note.items, checked),
  }
  return { ...note, items: [...note.items, item] }
}

export function insertChecklistItemAfter(
  note: Note,
  afterId: string,
  text: string,
): { note: Note; id: string } {
  const after = note.items.find((item) => item.id === afterId)
  const checked = after?.checked ?? false
  const id = createId()
  const group = note.items
    .filter((item) => item.checked === checked)
    .sort((a, b) => a.sortKey - b.sortKey)
  const index = group.findIndex((item) => item.id === afterId)
  const inserted: ChecklistItem = { id, text, checked, sortKey: 0 }
  const nextGroup =
    index < 0
      ? [...group, inserted]
      : [...group.slice(0, index + 1), inserted, ...group.slice(index + 1)]
  const sort = new Map(nextGroup.map((item, itemIndex) => [item.id, itemIndex]))
  const items = [
    ...note.items.filter((item) => item.checked !== checked),
    ...nextGroup.map((item) => ({ ...item, sortKey: sort.get(item.id) ?? 0 })),
  ]
  return { note: { ...note, items }, id }
}

export function updateChecklistItemText(
  note: Note,
  itemId: string,
  text: string,
): Note {
  return {
    ...note,
    items: note.items.map((item) =>
      item.id === itemId ? { ...item, text } : item,
    ),
  }
}

export function removeChecklistItem(note: Note, itemId: string): Note {
  return { ...note, items: note.items.filter((item) => item.id !== itemId) }
}

export function toggleChecklistItem(note: Note, itemId: string): Note {
  const item = note.items.find((entry) => entry.id === itemId)
  if (!item) return note
  const checked = !item.checked
  const sortKey = nextItemSort(
    note.items.filter((entry) => entry.id !== itemId),
    checked,
  )
  return {
    ...note,
    items: note.items.map((entry) =>
      entry.id === itemId ? { ...entry, checked, sortKey } : entry,
    ),
  }
}

export function reorderChecklistItems(
  note: Note,
  activeId: string,
  overId: string,
): Note | null {
  const active = note.items.find((item) => item.id === activeId)
  const over = note.items.find((item) => item.id === overId)
  if (!active || !over || active.checked !== over.checked) return null
  const group = note.items
    .filter((item) => item.checked === active.checked)
    .sort((a, b) => a.sortKey - b.sortKey)
  const from = group.findIndex((item) => item.id === activeId)
  const to = group.findIndex((item) => item.id === overId)
  if (from < 0 || to < 0 || from === to) return null
  const moved = arrayMove(group, from, to)
  const sort = new Map(moved.map((item, index) => [item.id, index]))
  return {
    ...note,
    items: note.items.map((item) =>
      sort.has(item.id) ? { ...item, sortKey: sort.get(item.id) ?? item.sortKey } : item,
    ),
  }
}

export function convertNote(note: Note): Note {
  if (note.type === "text") {
    const lines = note.text.split(/\r?\n/)
    const meaningful = lines.filter((line, index) => {
      if (line.trim()) return true
      return lines.length === 1 && index === 0
    })
    const items = (meaningful.length > 0 ? meaningful : [""]).map(
      (text, index) => ({
        id: createId(),
        text,
        checked: false,
        sortKey: index,
      }),
    )
    return { ...note, type: "checklist", text: "", items, checklistCollapsed: true }
  }
  const ordered = [...note.items].sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1
    return a.sortKey - b.sortKey
  })
  return {
    ...note,
    type: "text",
    text: ordered.map((item) => item.text).join("\n"),
    items: [],
  }
}

export function sortForHome(notes: Note[]): Note[] {
  return notes.slice().sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey
    return b.updatedAt - a.updatedAt
  })
}

import type { Label, Note, Screen } from "@/types"

export function noteSearchText(note: Note, labels: Label[]): string {
  const names = labels
    .filter((label) => note.labelIds.includes(label.id))
    .map((label) => label.name)
  return [note.title, note.text, ...note.items.map((item) => item.text), ...names]
    .join("\n")
    .toLowerCase()
}

export function matchesQuery(note: Note, query: string, labels: Label[]): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const haystack = noteSearchText(note, labels)
  return terms.every((term) => haystack.includes(term))
}

export function selectNotes(
  notes: Note[],
  labels: Label[],
  options: { screen: Screen; query: string; labelId: string | null },
): Note[] {
  const query = options.query.trim()
  const selected = notes.filter((note) => {
    if (options.screen === "trash") {
      if (!note.trashed) return false
      return matchesQuery(note, query, labels)
    }
    if (note.trashed) return false
    if (query) {
      if (options.labelId && !note.labelIds.includes(options.labelId)) return false
      return matchesQuery(note, query, labels)
    }
    if (options.screen === "archive") return note.archived
    if (note.archived) return false
    if (options.labelId && !note.labelIds.includes(options.labelId)) return false
    return true
  })

  if (options.screen === "trash") {
    selected.sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0))
    return selected
  }
  if (query || options.screen === "archive") {
    selected.sort((a, b) => b.updatedAt - a.updatedAt)
    return selected
  }
  selected.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey
    return b.updatedAt - a.updatedAt
  })
  return selected
}

export function canReorder(options: {
  screen: Screen
  query: string
  labelId: string | null
}): boolean {
  return options.screen === "home" && !options.query.trim() && !options.labelId
}

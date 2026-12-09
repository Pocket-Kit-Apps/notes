import { normalizeColor } from "@/lib/colors"
import type { ChecklistItem, Label, Note, Settings } from "@/types"
import { DEFAULT_SETTINGS, NOTE_COLORS } from "@/types"

export const BACKUP_FORMAT = "notes-backup"
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  notes: Note[]
  labels: Label[]
  settings?: Settings
}

export interface BackupIssue {
  message: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function sanitizeItem(value: unknown, index: number): ChecklistItem | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== "string" || !value.id) return null
  return {
    id: value.id,
    text: typeof value.text === "string" ? value.text : "",
    checked: value.checked === true,
    sortKey: typeof value.sortKey === "number" ? value.sortKey : index,
  }
}

export function sanitizeNote(value: unknown): Note | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== "string" || !value.id) return null
  if (value.type !== "text" && value.type !== "checklist") return null
  const items = Array.isArray(value.items)
    ? value.items
        .map((item, index) => sanitizeItem(item, index))
        .filter((item): item is ChecklistItem => item != null)
    : []
  const color = normalizeColor(value.color)
  const knownColor =
    typeof value.color === "string" &&
    (NOTE_COLORS as readonly string[]).includes(value.color)
      ? (value.color as Note["color"])
      : color
  return {
    id: value.id,
    type: value.type,
    title: typeof value.title === "string" ? value.title : "",
    text: typeof value.text === "string" ? value.text : "",
    items,
    color: knownColor,
    pinned: value.pinned === true,
    archived: value.archived === true,
    trashed: value.trashed === true,
    trashedAt: typeof value.trashedAt === "number" ? value.trashedAt : null,
    labelIds: Array.isArray(value.labelIds)
      ? value.labelIds.filter((id): id is string => typeof id === "string")
      : [],
    sortKey: typeof value.sortKey === "number" ? value.sortKey : 0,
    createdAt: typeof value.createdAt === "number" ? value.createdAt : Date.now(),
    updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : Date.now(),
    checklistCollapsed: value.checklistCollapsed !== false,
    ...(typeof value.keepKey === "string" ? { keepKey: value.keepKey } : {}),
  }
}

function sanitizeLabel(value: unknown): Label | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== "string" || !value.id) return null
  if (typeof value.name !== "string" || !value.name.trim()) return null
  return {
    id: value.id,
    name: value.name.trim(),
    createdAt: typeof value.createdAt === "number" ? value.createdAt : Date.now(),
  }
}

function sanitizeSettings(value: unknown): Settings | undefined {
  if (!isRecord(value)) return undefined
  const theme =
    value.theme === "light" || value.theme === "dark" || value.theme === "system"
      ? value.theme
      : DEFAULT_SETTINGS.theme
  const view = value.view === "list" || value.view === "grid" ? value.view : DEFAULT_SETTINGS.view
  return { theme, view }
}

export function exportBackup(
  notes: Note[],
  labels: Label[],
  settings: Settings,
  now = new Date(),
): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    notes,
    labels,
    settings,
  }
}

export function parseBackup(value: unknown): { backup: BackupFile } | { error: string } {
  if (!isRecord(value)) return { error: "That file is not a notes backup." }
  if (value.format !== BACKUP_FORMAT) {
    if ("userEditedTimestampUsec" in value || "listContent" in value || "textContent" in value) {
      return {
        error: "This looks like a Google Keep file. Use Import from Google Keep.",
      }
    }
    return { error: "That file is not a notes backup." }
  }
  if (typeof value.version !== "number" || value.version > BACKUP_VERSION) {
    return { error: "This backup is from a newer version of Notes." }
  }
  const notes = Array.isArray(value.notes)
    ? value.notes
        .map((note) => sanitizeNote(note))
        .filter((note): note is Note => note != null)
    : []
  const labels = Array.isArray(value.labels)
    ? value.labels
        .map((label) => sanitizeLabel(label))
        .filter((label): label is Label => label != null)
    : []
  const labelIds = new Set(labels.map((label) => label.id))
  const cleanedNotes = notes.map((note) => ({
    ...note,
    labelIds: note.labelIds.filter((id) => labelIds.has(id)),
  }))
  return {
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date().toISOString(),
      notes: cleanedNotes,
      labels,
      settings: sanitizeSettings(value.settings),
    },
  }
}

export function mergeBackup(
  currentNotes: Note[],
  currentLabels: Label[],
  backup: BackupFile,
): { notes: Note[]; labels: Label[]; addedNotes: number; addedLabels: number } {
  const labels = currentLabels.slice()
  const byName = new Map(labels.map((label) => [label.name, label]))
  const idMap = new Map<string, string>()
  let addedLabels = 0
  for (const label of backup.labels) {
    const existing = byName.get(label.name)
    if (existing) {
      idMap.set(label.id, existing.id)
      continue
    }
    labels.push(label)
    byName.set(label.name, label)
    idMap.set(label.id, label.id)
    addedLabels += 1
  }
  const noteIds = new Set(currentNotes.map((note) => note.id))
  const notes = currentNotes.slice()
  let addedNotes = 0
  for (const note of backup.notes) {
    if (noteIds.has(note.id)) continue
    notes.push({
      ...note,
      labelIds: note.labelIds.map((id) => idMap.get(id) ?? id),
    })
    noteIds.add(note.id)
    addedNotes += 1
  }
  return { notes, labels, addedNotes, addedLabels }
}

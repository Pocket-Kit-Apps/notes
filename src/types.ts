export const NOTE_COLORS = [
  "DEFAULT",
  "RED",
  "ORANGE",
  "YELLOW",
  "GREEN",
  "TEAL",
  "BLUE",
  "CERULEAN",
  "PURPLE",
  "PINK",
  "BROWN",
  "GRAY",
] as const

export type NoteColor = (typeof NOTE_COLORS)[number]

export type NoteType = "text" | "checklist"

export interface ChecklistItem {
  id: string
  text: string
  checked: boolean
  sortKey: number
}

export interface Note {
  id: string
  type: NoteType
  title: string
  text: string
  items: ChecklistItem[]
  color: NoteColor
  pinned: boolean
  archived: boolean
  trashed: boolean
  trashedAt: number | null
  labelIds: string[]
  sortKey: number
  createdAt: number
  updatedAt: number
  checklistCollapsed: boolean
  /** Stable key from a Google Keep Takeout note, used to skip duplicate imports. */
  keepKey?: string
}

export interface Label {
  id: string
  name: string
  createdAt: number
}

export type ThemeSetting = "light" | "dark" | "system"
export type ViewMode = "grid" | "list"
export type Screen = "home" | "archive" | "trash"

export interface Settings {
  theme: ThemeSetting
  view: ViewMode
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  view: "grid",
}

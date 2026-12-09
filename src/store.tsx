import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { exportBackup, mergeBackup, parseBackup, type BackupFile } from "@/lib/backup"
import {
  deleteLabelRow,
  deleteNoteRow,
  deleteNoteRows,
  loadDatabase,
  putLabel,
  putNote,
  putNotes,
  putSettings,
  replaceDatabase,
} from "@/lib/db"
import { readKeepFiles, type KeepImportResult } from "@/lib/keep"
import { createId } from "@/lib/id"
import { isTrashExpired, nextSortKey, toggleChecklistItem } from "@/lib/notes"
import {
  DEFAULT_SETTINGS,
  type Label,
  type Note,
  type Screen,
  type Settings,
  type ThemeSetting,
  type ViewMode,
} from "@/types"

interface ToastState {
  message: string
  undo?: () => void
}

interface NotesContextValue {
  ready: boolean
  error: string | null
  notes: Note[]
  labels: Label[]
  settings: Settings
  dark: boolean
  screen: Screen
  labelFilterId: string | null
  query: string
  toast: ToastState | null
  setScreen: (screen: Screen) => void
  setLabelFilterId: (id: string | null) => void
  setQuery: (query: string) => void
  setTheme: (theme: ThemeSetting) => void
  setView: (view: ViewMode) => void
  dismissToast: () => void
  upsertNote: (note: Note) => Promise<void>
  deleteNote: (id: string) => Promise<void>
  trashNote: (id: string) => Promise<void>
  restoreNote: (id: string) => Promise<void>
  archiveNote: (id: string) => Promise<void>
  unarchiveNote: (id: string) => Promise<void>
  togglePin: (id: string) => Promise<void>
  toggleItem: (noteId: string, itemId: string) => Promise<void>
  commitOrder: (ordered: Note[]) => Promise<void>
  createLabel: (name: string) => Promise<Label | null>
  renameLabel: (id: string, name: string) => Promise<string | null>
  deleteLabel: (id: string) => Promise<void>
  emptyTrash: () => Promise<number>
  importKeep: (files: File[]) => Promise<KeepImportResult>
  downloadBackup: () => void
  importBackup: (backup: BackupFile, mode: "replace" | "merge") => Promise<void>
  retry: () => void
}

const NotesContext = createContext<NotesContextValue | null>(null)

const THEME_KEY = "notes-theme"

function applyTheme(theme: ThemeSetting, darkSystem: boolean): boolean {
  const dark = theme === "dark" || (theme === "system" && darkSystem)
  document.documentElement.classList.toggle("dark", dark)
  document.documentElement.style.colorScheme = dark ? "dark" : "light"
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#202124" : "#ffffff")
  return dark
}

export function NotesProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [labels, setLabels] = useState<Label[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [dark, setDark] = useState(() =>
    typeof window !== "undefined" &&
    (localStorage.getItem(THEME_KEY) === "dark" ||
      (localStorage.getItem(THEME_KEY) !== "light" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches)),
  )
  const [screen, setScreenState] = useState<Screen>("home")
  const [labelFilterId, setLabelFilterId] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [toast, setToast] = useState<ToastState | null>(null)
  const [loadId, setLoadId] = useState(0)
  const notesRef = useRef(notes)
  const labelsRef = useRef(labels)
  const settingsRef = useRef(settings)
  const toastTimer = useRef(0)
  notesRef.current = notes
  labelsRef.current = labels
  settingsRef.current = settings

  const notify = useCallback((message: string, undo?: () => void) => {
    window.clearTimeout(toastTimer.current)
    setToast({ message, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), 5000)
  }, [])

  const dismissToast = useCallback(() => {
    window.clearTimeout(toastTimer.current)
    setToast(null)
  }, [])

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setError(null)
    loadDatabase()
      .then(async (data) => {
        if (cancelled) return
        const expired = data.notes.filter((note) => isTrashExpired(note))
        if (expired.length > 0) await deleteNoteRows(expired.map((note) => note.id))
        if (cancelled) return
        const nextSettings = data.settings ?? DEFAULT_SETTINGS
        setNotes(data.notes.filter((note) => !isTrashExpired(note)))
        setLabels(data.labels)
        setSettings(nextSettings)
        localStorage.setItem(THEME_KEY, nextSettings.theme)
        setReady(true)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : "Storage could not be opened.")
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [loadId])

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const update = () => setDark(applyTheme(settings.theme, media.matches))
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [settings.theme])

  useEffect(() => {
    const purge = () => {
      const expired = notesRef.current.filter((note) => isTrashExpired(note))
      if (expired.length === 0) return
      const ids = new Set(expired.map((note) => note.id))
      setNotes((current) => current.filter((note) => !ids.has(note.id)))
      void deleteNoteRows([...ids])
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") purge()
    }
    document.addEventListener("visibilitychange", onVisible)
    const timer = window.setInterval(purge, 5 * 60 * 1000)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      window.clearInterval(timer)
    }
  }, [])

  const persistSettings = useCallback(async (next: Settings) => {
    settingsRef.current = next
    setSettings(next)
    localStorage.setItem(THEME_KEY, next.theme)
    await putSettings(next)
  }, [])

  const upsertNote = useCallback(async (note: Note) => {
    notesRef.current = notesRef.current.some((item) => item.id === note.id)
      ? notesRef.current.map((item) => (item.id === note.id ? note : item))
      : [note, ...notesRef.current]
    setNotes(notesRef.current)
    await putNote(note)
  }, [])

  const deleteNote = useCallback(async (id: string) => {
    notesRef.current = notesRef.current.filter((note) => note.id !== id)
    setNotes(notesRef.current)
    await deleteNoteRow(id)
  }, [])

  const trashNote = useCallback(
    async (id: string) => {
      const note = notesRef.current.find((item) => item.id === id)
      if (!note || note.trashed) return
      const snapshot = note
      await upsertNote({ ...note, trashed: true, trashedAt: Date.now(), updatedAt: Date.now() })
      notify("Note moved to trash", () => {
        void upsertNote(snapshot)
      })
    },
    [notify, upsertNote],
  )

  const restoreNote = useCallback(
    async (id: string) => {
      const note = notesRef.current.find((item) => item.id === id)
      if (!note) return
      const pinned = note.pinned && !note.archived
      await upsertNote({
        ...note,
        trashed: false,
        trashedAt: null,
        sortKey: nextSortKey(
          notesRef.current.filter((item) => item.id !== id),
          pinned,
        ),
        updatedAt: Date.now(),
      })
      notify(note.archived ? "Note restored to archive" : "Note restored")
    },
    [notify, upsertNote],
  )

  const archiveNote = useCallback(
    async (id: string) => {
      const note = notesRef.current.find((item) => item.id === id)
      if (!note || note.archived || note.trashed) return
      const snapshot = note
      await upsertNote({
        ...note,
        archived: true,
        pinned: false,
        updatedAt: Date.now(),
      })
      notify("Note archived", () => {
        void upsertNote(snapshot)
      })
    },
    [notify, upsertNote],
  )

  const unarchiveNote = useCallback(
    async (id: string) => {
      const note = notesRef.current.find((item) => item.id === id)
      if (!note) return
      await upsertNote({
        ...note,
        archived: false,
        sortKey: nextSortKey(
          notesRef.current.filter((item) => item.id !== id),
          false,
        ),
        updatedAt: Date.now(),
      })
      notify("Note unarchived")
    },
    [notify, upsertNote],
  )

  const togglePin = useCallback(
    async (id: string) => {
      const note = notesRef.current.find((item) => item.id === id)
      if (!note) return
      const pinned = !note.pinned
      await upsertNote({
        ...note,
        pinned,
        sortKey: nextSortKey(
          notesRef.current.filter((item) => item.id !== id),
          pinned,
        ),
        updatedAt: Date.now(),
      })
    },
    [upsertNote],
  )

  const toggleItem = useCallback(
    async (noteId: string, itemId: string) => {
      const note = notesRef.current.find((item) => item.id === noteId)
      if (!note) return
      await upsertNote({ ...toggleChecklistItem(note, itemId), updatedAt: Date.now() })
    },
    [upsertNote],
  )

  const commitOrder = useCallback(async (ordered: Note[]) => {
    const previous = new Map(notesRef.current.map((note) => [note.id, note.sortKey]))
    const changed = ordered.filter((note) => previous.get(note.id) !== note.sortKey)
    if (changed.length === 0) return
    const byId = new Map(ordered.map((note) => [note.id, note]))
    notesRef.current = notesRef.current.map((note) => byId.get(note.id) ?? note)
    setNotes(notesRef.current)
    await putNotes(changed)
  }, [])

  const createLabel = useCallback(
    async (name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return null
      const existing = labelsRef.current.find((label) => label.name === trimmed)
      if (existing) {
        notify("That label already exists")
        return existing
      }
      const label: Label = { id: createId(), name: trimmed, createdAt: Date.now() }
      labelsRef.current = [...labelsRef.current, label]
      setLabels(labelsRef.current)
      await putLabel(label)
      return label
    },
    [notify],
  )

  const renameLabel = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return "Enter a name."
      if (labelsRef.current.some((label) => label.name === trimmed && label.id !== id)) {
        return "That label already exists."
      }
      const label = labelsRef.current.find((item) => item.id === id)
      if (!label) return "Label not found."
      const next = { ...label, name: trimmed }
      labelsRef.current = labelsRef.current.map((item) => (item.id === id ? next : item))
      setLabels(labelsRef.current)
      await putLabel(next)
      return null
    },
    [],
  )

  const deleteLabel = useCallback(async (id: string) => {
    labelsRef.current = labelsRef.current.filter((label) => label.id !== id)
    setLabels(labelsRef.current)
    const changed = notesRef.current
      .filter((note) => note.labelIds.includes(id))
      .map((note) => ({ ...note, labelIds: note.labelIds.filter((labelId) => labelId !== id) }))
    if (changed.length > 0) {
      const byId = new Map(changed.map((note) => [note.id, note]))
      notesRef.current = notesRef.current.map((note) => byId.get(note.id) ?? note)
      setNotes(notesRef.current)
      await putNotes(changed)
    }
    await deleteLabelRow(id)
    setLabelFilterId((current) => (current === id ? null : current))
  }, [])

  const emptyTrash = useCallback(async () => {
    const ids = notesRef.current.filter((note) => note.trashed).map((note) => note.id)
    if (ids.length === 0) return 0
    notesRef.current = notesRef.current.filter((note) => !note.trashed)
    setNotes(notesRef.current)
    await deleteNoteRows(ids)
    return ids.length
  }, [])

  const importKeep = useCallback(async (files: File[]) => {
    const built = await readKeepFiles(files, notesRef.current, labelsRef.current)
    if (built.notes.length > 0 || built.labels.length !== labelsRef.current.length) {
      const labelIds = new Set(labelsRef.current.map((label) => label.id))
      const newLabels = built.labels.filter((label) => !labelIds.has(label.id))
      for (const label of newLabels) await putLabel(label)
      if (built.notes.length > 0) await putNotes(built.notes)
      labelsRef.current = built.labels
      notesRef.current = [...built.notes, ...notesRef.current]
      setLabels(built.labels)
      setNotes(notesRef.current)
    }
    return built.result
  }, [])

  const downloadBackup = useCallback(() => {
    const backup = exportBackup(notesRef.current, labelsRef.current, settingsRef.current)
    const stamp = backup.exportedAt.slice(0, 10)
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `notes-backup-${stamp}.json`
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    notify("Backup downloaded")
  }, [notify])

  const importBackup = useCallback(
    async (backup: BackupFile, mode: "replace" | "merge") => {
      if (mode === "replace") {
        const settingsNext = backup.settings ?? settingsRef.current
        await replaceDatabase(backup.notes, backup.labels, settingsNext)
        notesRef.current = backup.notes
        labelsRef.current = backup.labels
        setNotes(backup.notes)
        setLabels(backup.labels)
        await persistSettings(settingsNext)
        notify("Backup replaced the notes on this device")
        return
      }
      const merged = mergeBackup(notesRef.current, labelsRef.current, backup)
      await replaceDatabase(merged.notes, merged.labels, null)
      notesRef.current = merged.notes
      labelsRef.current = merged.labels
      setNotes(merged.notes)
      setLabels(merged.labels)
      notify(
        merged.addedNotes === 1
          ? "Added 1 note from the backup"
          : `Added ${merged.addedNotes} notes from the backup`,
      )
    },
    [notify, persistSettings],
  )

  const setScreen = useCallback((next: Screen) => {
    setScreenState(next)
    if (next !== "home") setLabelFilterId(null)
  }, [])

  const setTheme = useCallback(
    (theme: ThemeSetting) => {
      void persistSettings({ ...settingsRef.current, theme })
    },
    [persistSettings],
  )

  const setView = useCallback(
    (view: ViewMode) => {
      void persistSettings({ ...settingsRef.current, view })
    },
    [persistSettings],
  )

  const value = useMemo<NotesContextValue>(
    () => ({
      ready,
      error,
      notes,
      labels,
      settings,
      dark,
      screen,
      labelFilterId,
      query,
      toast,
      setScreen,
      setLabelFilterId,
      setQuery,
      setTheme,
      setView,
      dismissToast,
      upsertNote,
      deleteNote,
      trashNote,
      restoreNote,
      archiveNote,
      unarchiveNote,
      togglePin,
      toggleItem,
      commitOrder,
      createLabel,
      renameLabel,
      deleteLabel,
      emptyTrash,
      importKeep,
      downloadBackup,
      importBackup,
      retry: () => setLoadId((id) => id + 1),
    }),
    [
      ready,
      error,
      notes,
      labels,
      settings,
      dark,
      screen,
      labelFilterId,
      query,
      toast,
      setScreen,
      dismissToast,
      upsertNote,
      deleteNote,
      trashNote,
      restoreNote,
      archiveNote,
      unarchiveNote,
      togglePin,
      toggleItem,
      commitOrder,
      createLabel,
      renameLabel,
      deleteLabel,
      emptyTrash,
      importKeep,
      downloadBackup,
      importBackup,
      setTheme,
      setView,
    ],
  )

  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>
}

export function useNotes(): NotesContextValue {
  const value = useContext(NotesContext)
  if (!value) throw new Error("useNotes must be used within NotesProvider")
  return value
}

export function parseBackupFile(text: string): ReturnType<typeof parseBackup> {
  try {
    return parseBackup(JSON.parse(text) as unknown)
  } catch {
    return { error: "That file is not valid JSON." }
  }
}

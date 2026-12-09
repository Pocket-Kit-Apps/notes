import { useEffect, useMemo, useState } from "react"
import {
  ArrowLeft,
  LayoutGrid,
  List,
  Menu,
  Plus,
  Search,
  X,
} from "lucide-react"
import { AppDrawer } from "@/components/app-drawer"
import { NoteBoard } from "@/components/note-board"
import { NoteEditor } from "@/components/note-editor"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { describeKeepImport, type KeepImportResult } from "@/lib/keep"
import { blankNote, columnCount } from "@/lib/notes"
import { bindOverlayHistory, retainOverlay } from "@/lib/overlay"
import { canReorder, selectNotes } from "@/lib/search"
import { parseBackupFile, useNotes } from "@/store"
import type { BackupFile } from "@/lib/backup"
import type { Note } from "@/types"

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
}

export function AppShell() {
  const notesApi = useNotes()
  const {
    ready,
    error,
    notes,
    labels,
    settings,
    dark,
    screen,
    labelFilterId,
    setLabelFilterId,
    setScreen,
    query,
    setQuery,
    toast,
    dismissToast,
    setView,
    retry,
    importKeep,
    importBackup,
    emptyTrash,
    deleteNote,
    restoreNote,
    unarchiveNote,
    togglePin,
    toggleItem,
    commitOrder,
  } = notesApi
  const [menu, setMenu] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [session, setSession] = useState<{ note: Note; isNew: boolean } | null>(null)
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 390 : window.innerWidth))
  const [keepResult, setKeepResult] = useState<KeepImportResult | null>(null)
  const [importing, setImporting] = useState(false)
  const [backupChoice, setBackupChoice] = useState<BackupFile | null>(null)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [confirmEmpty, setConfirmEmpty] = useState(false)
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null)
  const [draggingFiles, setDraggingFiles] = useState(false)

  useEffect(() => {
    bindOverlayHistory()
  }, [])

  useEffect(() => {
    if (!menu) return
    return retainOverlay(() => setMenu(false))
  }, [menu])

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      if (event.key === "Escape" && searchOpen && !session) {
        setQuery("")
        setSearchOpen(false)
        return
      }
      if (!typing && event.key === "/" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [searchOpen, session, setQuery])

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as InstallPrompt)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    return () => window.removeEventListener("beforeinstallprompt", onPrompt)
  }, [])

  useEffect(() => {
    const over = (event: DragEvent) => {
      if ([...(event.dataTransfer?.types ?? [])].includes("Files")) {
        event.preventDefault()
        setDraggingFiles(true)
      }
    }
    const leave = () => setDraggingFiles(false)
    const drop = (event: DragEvent) => {
      if (![...(event.dataTransfer?.types ?? [])].includes("Files")) return
      event.preventDefault()
      setDraggingFiles(false)
      const files = [...(event.dataTransfer?.files ?? [])]
      if (files.length > 0) void startKeepImport(files)
    }
    window.addEventListener("dragover", over)
    window.addEventListener("dragleave", leave)
    window.addEventListener("drop", drop)
    return () => {
      window.removeEventListener("dragover", over)
      window.removeEventListener("dragleave", leave)
      window.removeEventListener("drop", drop)
    }
  }, [])

  const columns = columnCount(width, settings.view)
  const visible = useMemo(
    () => selectNotes(notes, labels, { screen, query, labelId: labelFilterId }),
    [notes, labels, screen, query, labelFilterId],
  )
  const reorder = canReorder({ screen, query, labelId: labelFilterId })
  const label = labels.find((item) => item.id === labelFilterId) ?? null
  const title = query.trim()
    ? "Search"
    : label && screen === "home"
      ? label.name
      : screen === "archive"
        ? "Archive"
        : screen === "trash"
          ? "Trash"
          : "Notes"

  useEffect(() => {
    document.title = title === "Notes" ? "Notes" : `${title} · Notes`
  }, [title])

  async function startKeepImport(files: File[]) {
    setImporting(true)
    try {
      const result = await importKeep(files)
      setKeepResult(result)
    } finally {
      setImporting(false)
    }
  }

  async function startBackupImport(file: File) {
    const text = await file.text()
    const parsed = parseBackupFile(text)
    if ("error" in parsed) {
      setBackupError(parsed.error)
      return
    }
    setBackupChoice(parsed.backup)
  }

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-muted-foreground">
        Opening notes…
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-xl font-medium">Notes couldn’t open storage on this device</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Private browsing or a blocked database can cause this. Nothing was sent off the device.
        </p>
        <Button type="button" className="h-12 px-6" onClick={retry}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground" data-screen={screen} data-view={settings.view}>
      <header className="z-20 border-b bg-background pt-[env(safe-area-inset-top)]">
        {searchOpen ? (
          <div className="flex items-center gap-1 px-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-touch"
              aria-label="Close search"
              onClick={() => {
                setQuery("")
                setSearchOpen(false)
              }}
            >
              <ArrowLeft />
            </Button>
            <input
              autoFocus
              aria-label="Search notes"
              placeholder="Search notes"
              value={query}
              className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <Button type="button" variant="ghost" size="icon-touch" aria-label="Clear search" onClick={() => setQuery("")}>
                <X />
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-1 px-1">
            <Button type="button" variant="ghost" size="icon-touch" aria-label="Main menu" onClick={() => setMenu(true)}>
              <Menu />
            </Button>
            <h1 className="min-w-0 flex-1 truncate px-1 text-lg font-medium">{title}</h1>
            <Button type="button" variant="ghost" size="icon-touch" aria-label="Search" onClick={() => setSearchOpen(true)}>
              <Search />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-touch"
              aria-label={settings.view === "grid" ? "Switch to list" : "Switch to grid"}
              aria-pressed={settings.view === "list"}
              onClick={() => setView(settings.view === "grid" ? "list" : "grid")}
            >
              {settings.view === "grid" ? <List /> : <LayoutGrid />}
            </Button>
          </div>
        )}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3 sm:px-4" data-columns={columns}>
        {screen === "home" && !query.trim() ? (
          <div className="mx-auto mb-3 max-w-2xl">
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 rounded-lg border bg-card px-4 text-left text-base text-muted-foreground shadow-sm"
              onClick={() =>
                setSession({
                  isNew: true,
                  note: blankNote(notes, label ? { labelIds: [label.id] } : {}),
                })
              }
            >
              <Plus className="size-5" />
              Take a note…
            </button>
          </div>
        ) : null}
        {label && screen === "home" && !query.trim() ? (
          <div className="mx-auto mb-3 flex max-w-2xl items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Showing “{label.name}”</p>
            <Button type="button" variant="ghost" className="h-12" onClick={() => setLabelFilterId(null)}>
              Clear
            </Button>
          </div>
        ) : null}
        {query.trim() ? (
          <p className="mx-auto mb-3 max-w-2xl text-sm text-muted-foreground">
            {visible.length === 1 ? "1 note" : `${visible.length} notes`}{" "}
            {screen === "trash" ? "in trash" : "in notes and archive"}
          </p>
        ) : null}
        {screen === "trash" ? (
          <div className="mx-auto mb-3 flex max-w-2xl items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Notes in trash are deleted after 30 days.</p>
            <Button
              type="button"
              variant="outline"
              className="h-12 shrink-0"
              disabled={visible.length === 0}
              onClick={() => setConfirmEmpty(true)}
            >
              Empty trash
            </Button>
          </div>
        ) : null}
        {visible.length === 0 ? (
          <EmptyState
            screen={screen}
            searching={query.trim().length > 0}
            filtered={Boolean(label) && screen === "home"}
          />
        ) : (
          <div className={settings.view === "list" ? "mx-auto max-w-2xl" : undefined}>
            <NoteBoard
              notes={visible}
              labels={labels}
              dark={dark}
              columns={columns}
              reorder={reorder}
              trash={screen === "trash"}
              showArchiveBadge={query.trim().length > 0}
              onOpen={(note) => setSession({ note, isNew: false })}
              onTogglePin={(id) => void togglePin(id)}
              onToggleItem={(noteId, itemId) => void toggleItem(noteId, itemId)}
              onFilterLabel={(id) => {
                setScreen("home")
                setLabelFilterId(id)
                setQuery("")
                setSearchOpen(false)
              }}
              onRestore={(id) => void restoreNote(id)}
              onDeleteForever={(id) => void deleteNote(id)}
              onUnarchive={(id) => void unarchiveNote(id)}
              onReorder={(ordered) => void commitOrder(ordered)}
            />
          </div>
        )}
      </main>
      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-3">
          <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-neutral-900 px-4 py-2 text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900">
            <span className="text-sm">{toast.message}</span>
            {toast.undo ? (
              <button type="button" className="min-h-11 px-3 text-sm font-medium" onClick={() => { toast.undo?.(); dismissToast() }}>
                Undo
              </button>
            ) : (
              <button type="button" className="min-h-11 px-3 text-sm font-medium" onClick={dismissToast}>
                Dismiss
              </button>
            )}
          </div>
        </div>
      ) : null}
      <AppDrawer
        open={menu}
        onOpenChange={setMenu}
        onImportKeep={(files) => void startKeepImport(files)}
        onImportBackup={(file) => void startBackupImport(file)}
        canInstall={installEvent != null}
        onInstall={() => {
          void installEvent?.prompt().then(() => setInstallEvent(null))
        }}
      />
      {session ? (
        <NoteEditor initial={session.note} isNew={session.isNew} onClose={() => setSession(null)} />
      ) : null}
      <Dialog open={keepResult != null || importing} onOpenChange={(open) => { if (!open) setKeepResult(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{importing ? "Importing Keep" : "Keep import"}</DialogTitle>
            <DialogDescription>
              {importing
                ? "Reading the export on this device."
                : "Google Keep notes were read in this browser. Images are not copied."}
            </DialogDescription>
          </DialogHeader>
          {keepResult ? (
            <ul className="max-h-72 space-y-2 overflow-y-auto text-sm">
              {describeKeepImport(keepResult).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
          <DialogFooter>
            <Button type="button" className="h-12" onClick={() => setKeepResult(null)} disabled={importing}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={backupChoice != null} onOpenChange={(open) => { if (!open) setBackupChoice(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Import backup</DialogTitle>
            <DialogDescription>
              This backup has {backupChoice?.notes.length ?? 0} notes and {backupChoice?.labels.length ?? 0} labels.
              Replace removes everything currently on this device. Add keeps current notes and skips duplicates.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:flex-col">
            <Button
              type="button"
              variant="destructive"
              className="h-12"
              onClick={() => {
                if (!backupChoice) return
                void importBackup(backupChoice, "replace").then(() => setBackupChoice(null))
              }}
            >
              Replace notes
            </Button>
            <Button
              type="button"
              className="h-12"
              onClick={() => {
                if (!backupChoice) return
                void importBackup(backupChoice, "merge").then(() => setBackupChoice(null))
              }}
            >
              Add to notes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={backupError != null} onOpenChange={(open) => { if (!open) setBackupError(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Couldn’t import backup</DialogTitle>
            <DialogDescription>{backupError}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" className="h-12" onClick={() => setBackupError(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirmEmpty} onOpenChange={setConfirmEmpty}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Empty trash?</DialogTitle>
            <DialogDescription>Every note in trash will be deleted forever.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-12" onClick={() => setConfirmEmpty(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-12"
              onClick={() => {
                void emptyTrash().then(() => setConfirmEmpty(false))
              }}
            >
              Empty trash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {draggingFiles ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-6 text-center text-white">
          <p className="max-w-sm text-lg font-medium">Drop a Keep .zip or JSON files to import</p>
        </div>
      ) : null}
      <span className="sr-only" data-ready="true">
        Ready
      </span>
    </div>
  )
}

function EmptyState({
  screen,
  searching,
  filtered,
}: {
  screen: "home" | "archive" | "trash"
  searching: boolean
  filtered: boolean
}) {
  const copy = searching
    ? ["No matching notes", "Try a word from a title, a checklist, or a label."]
    : filtered
      ? ["No notes with this label", "Add the label from a note, or clear the filter."]
      : screen === "archive"
        ? ["Nothing archived", "Archive hides a note from the main grid without deleting it."]
        : screen === "trash"
          ? ["Trash is empty", "Deleted notes stay here for 30 days."]
          : ["No notes yet", "Write something down, or import a Google Keep export from the menu."]
  return (
    <div className="mx-auto max-w-sm px-6 py-16 text-center">
      <h2 className="text-lg font-medium">{copy[0]}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{copy[1]}</p>
    </div>
  )
}

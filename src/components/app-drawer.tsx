import { useRef, useState, type ReactNode } from "react"
import {
  Archive,
  Download,
  Monitor,
  Moon,
  Pencil,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { useNotes } from "@/store"
import type { ThemeSetting } from "@/types"

export function AppDrawer({
  open,
  onOpenChange,
  onImportKeep,
  onImportBackup,
  canInstall,
  onInstall,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImportKeep: (files: File[]) => void
  onImportBackup: (file: File) => void
  canInstall: boolean
  onInstall: () => void
}) {
  const {
    screen,
    setScreen,
    labels,
    labelFilterId,
    setLabelFilterId,
    settings,
    setTheme,
    createLabel,
    renameLabel,
    deleteLabel,
    downloadBackup,
  } = useNotes()
  const keepRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)
  const [newLabel, setNewLabel] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState("")
  const [renameError, setRenameError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  function go(next: "home" | "archive" | "trash") {
    setScreen(next)
    setLabelFilterId(null)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" showCloseButton={false} className="w-[min(88vw,22rem)] gap-0 p-0">
        <SheetHeader className="flex-row items-center justify-between border-b px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <SheetTitle className="px-2 text-lg">Notes</SheetTitle>
          <SheetDescription className="sr-only">Navigation, labels, and backups</SheetDescription>
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="icon-touch" aria-label="Close menu">
              <X />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
          <nav className="px-2 py-2" aria-label="Notes sections">
            <NavButton
              active={screen === "home" && !labelFilterId}
              icon={<StickyNote className="size-5" />}
              onClick={() => go("home")}
            >
              Notes
            </NavButton>
            <NavButton
              active={screen === "archive"}
              icon={<Archive className="size-5" />}
              onClick={() => go("archive")}
            >
              Archive
            </NavButton>
            <NavButton
              active={screen === "trash"}
              icon={<Trash2 className="size-5" />}
              onClick={() => go("trash")}
            >
              Trash
            </NavButton>
          </nav>
          <div className="px-4 pt-2">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Labels</h2>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void createLabel(newLabel).then(() => setNewLabel(""))
              }}
            >
              <Input
                aria-label="New label"
                placeholder="New label"
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                className="h-12 text-base"
              />
              <Button type="submit" variant="secondary" className="h-12 px-4">
                Add
              </Button>
            </form>
            <ul className="mt-2">
              {labels.map((label) => (
                <li key={label.id} className="flex items-center">
                  {editingId === label.id ? (
                    <form
                      className="flex flex-1 gap-2 py-1"
                      onSubmit={(event) => {
                        event.preventDefault()
                        void renameLabel(label.id, editingName).then((error) => {
                          setRenameError(error)
                          if (!error) setEditingId(null)
                        })
                      }}
                    >
                      <Input
                        aria-label={`Rename ${label.name}`}
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        className="h-12 text-base"
                        autoFocus
                      />
                      <Button type="submit" className="h-12">
                        Save
                      </Button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={cn(
                          "min-h-12 flex-1 rounded-lg px-3 text-left text-base",
                          labelFilterId === label.id && "bg-[#feefc3] dark:bg-[#3c3422]",
                        )}
                        onClick={() => {
                          setScreen("home")
                          setLabelFilterId(label.id)
                          onOpenChange(false)
                        }}
                      >
                        {label.name}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`Rename ${label.name}`}
                        onClick={() => {
                          setEditingId(label.id)
                          setEditingName(label.name)
                          setRenameError(null)
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`Delete ${label.name}`}
                        onClick={() => setPendingDelete(label.id)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {renameError ? <p className="px-1 pt-1 text-sm text-destructive">{renameError}</p> : null}
            {pendingDelete ? (
              <div className="mt-2 rounded-lg border p-3">
                <p className="text-sm">Delete this label? It will be removed from every note.</p>
                <div className="mt-2 flex gap-2">
                  <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => setPendingDelete(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-12 flex-1"
                    onClick={() => {
                      void deleteLabel(pendingDelete)
                      setPendingDelete(null)
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          <div className="px-4 pt-6">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Appearance</h2>
            <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Appearance">
              {(
                [
                  ["light", "Light", Sun],
                  ["dark", "Dark", Moon],
                  ["system", "System", Monitor],
                ] as const
              ).map(([value, label, Icon]) => (
                <Button
                  key={value}
                  type="button"
                  variant={settings.theme === value ? "secondary" : "outline"}
                  aria-pressed={settings.theme === value}
                  className="h-16 flex-col gap-1 text-xs"
                  onClick={() => setTheme(value as ThemeSetting)}
                >
                  <Icon className="size-5" />
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="mt-6 space-y-1 px-2">
            <Button
              type="button"
              variant="ghost"
              className="h-12 w-full justify-start px-3 text-base"
              onClick={() => keepRef.current?.click()}
            >
              <Upload />
              Import from Google Keep
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-12 w-full justify-start px-3 text-base"
              onClick={downloadBackup}
            >
              <Download />
              Export backup
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-12 w-full justify-start px-3 text-base"
              onClick={() => backupRef.current?.click()}
            >
              <Upload />
              Import backup
            </Button>
            <input
              ref={keepRef}
              type="file"
              className="sr-only"
              accept=".json,.zip,.txt,application/json,application/zip,text/plain"
              multiple
              aria-label="Google Keep files"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                event.target.value = ""
                if (files.length === 0) return
                onOpenChange(false)
                onImportKeep(files)
              }}
            />
            <input
              ref={backupRef}
              type="file"
              className="sr-only"
              accept="application/json,.json"
              aria-label="Notes backup"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (!file) return
                onOpenChange(false)
                onImportBackup(file)
              }}
            />
          </div>
          <div className="px-4 pt-4 text-sm text-muted-foreground">
            <p>
              Images in a Keep export are skipped. Titles, text, checklists, colors, labels, pins,
              archive, trash, and dates are kept.
            </p>
            <p className="mt-2">
              Notes stay in this browser on this device. There is no account and no sync. Export a
              backup before clearing browser data.
            </p>
            {canInstall ? (
              <Button type="button" className="mt-3 h-12 w-full text-base" onClick={onInstall}>
                Install app
              </Button>
            ) : null}
            <p className="mt-3">
              On Android, open the browser menu and choose Install app or Add to Home screen.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function NavButton({
  active,
  icon,
  onClick,
  children,
}: {
  active: boolean
  icon: ReactNode
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base",
        active && "bg-[#feefc3] font-medium dark:bg-[#3c3422]",
      )}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  )
}

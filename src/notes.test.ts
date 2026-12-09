import { describe, expect, it } from "vitest"
import { parseBackup, exportBackup, mergeBackup } from "@/lib/backup"
import {
  columnCount,
  convertNote,
  daysLeftInTrash,
  isTrashExpired,
  reorderChecklistItems,
  reorderList,
  toggleChecklistItem,
  TRASH_RETENTION_MS,
} from "@/lib/notes"
import { canReorder, selectNotes } from "@/lib/search"
import type { Label, Note } from "@/types"

function note(partial: Partial<Note> & Pick<Note, "id">): Note {
  return {
    type: "text",
    title: "",
    text: "",
    items: [],
    color: "DEFAULT",
    pinned: false,
    archived: false,
    trashed: false,
    trashedAt: null,
    labelIds: [],
    sortKey: 0,
    createdAt: 1,
    updatedAt: 1,
    checklistCollapsed: true,
    ...partial,
  }
}

const labels: Label[] = [{ id: "l1", name: "Home", createdAt: 1 }]

describe("notes helpers", () => {
  it("uses two columns on a phone and one column in list view", () => {
    expect(columnCount(390, "grid")).toBe(2)
    expect(columnCount(360, "grid")).toBe(2)
    expect(columnCount(1100, "grid")).toBe(4)
    expect(columnCount(390, "list")).toBe(1)
  })

  it("reorders only inside the pinned or unpinned group", () => {
    const notes = [
      note({ id: "a", pinned: true, sortKey: 0, title: "A" }),
      note({ id: "b", pinned: true, sortKey: 1, title: "B" }),
      note({ id: "c", sortKey: 0, title: "C" }),
      note({ id: "d", sortKey: 1, title: "D" }),
    ]
    expect(reorderList(notes, "a", "c")).toBeNull()
    const moved = reorderList(notes, "c", "d")
    expect(moved?.map((item) => item.id)).toEqual(["a", "b", "d", "c"])
    expect(moved?.find((item) => item.id === "d")?.sortKey).toBe(0)
  })

  it("moves a checked item to the end of the checked group", () => {
    const start = note({
      id: "list",
      type: "checklist",
      items: [
        { id: "1", text: "Milk", checked: false, sortKey: 0 },
        { id: "2", text: "Eggs", checked: false, sortKey: 1 },
      ],
    })
    const checked = toggleChecklistItem(start, "1")
    expect(checked.items.find((item) => item.id === "1")).toMatchObject({ checked: true, sortKey: 0 })
    const reordered = reorderChecklistItems(
      {
        ...checked,
        items: [
          ...checked.items,
          { id: "3", text: "Bread", checked: true, sortKey: 1 },
        ],
      },
      "3",
      "1",
    )
    expect(reordered?.items.find((item) => item.id === "3")?.sortKey).toBe(0)
  })

  it("converts between text and a checklist without dropping lines", () => {
    const text = note({ id: "t", type: "text", text: "Milk\nEggs" })
    const list = convertNote(text)
    expect(list.type).toBe("checklist")
    expect(list.items.map((item) => item.text)).toEqual(["Milk", "Eggs"])
    expect(convertNote(list).text).toBe("Milk\nEggs")
  })

  it("expires trash after 30 days", () => {
    const now = Date.parse("2026-11-21T00:00:00Z")
    const fresh = note({ id: "fresh", trashed: true, trashedAt: now - 2 * 86400000 })
    const old = note({ id: "old", trashed: true, trashedAt: now - TRASH_RETENTION_MS - 1 })
    expect(isTrashExpired(fresh, now)).toBe(false)
    expect(isTrashExpired(old, now)).toBe(true)
    expect(daysLeftInTrash(fresh.trashedAt!, now)).toBe(28)
  })

  it("searches titles, checklist text, and labels, including archive but not trash", () => {
    const notes = [
      note({ id: "1", title: "Reminder", text: "Bring a notebook", labelIds: ["l1"], updatedAt: 2 }),
      note({ id: "2", type: "checklist", items: [{ id: "i", text: "Oat milk", checked: false, sortKey: 0 }] }),
      note({ id: "3", title: "Reminder copy", archived: true, updatedAt: 5 }),
      note({ id: "4", title: "Reminder old", trashed: true, trashedAt: 9 }),
    ]
    const found = selectNotes(notes, labels, { screen: "home", query: "reminder", labelId: null })
    expect(found.map((item) => item.id)).toEqual(["3", "1"])
    expect(selectNotes(notes, labels, { screen: "home", query: "oat home", labelId: null }).map((item) => item.id)).toEqual([])
    expect(selectNotes(notes, labels, { screen: "home", query: "milk", labelId: null }).map((item) => item.id)).toEqual(["2"])
    expect(canReorder({ screen: "home", query: "", labelId: null })).toBe(true)
    expect(canReorder({ screen: "home", query: "reminder", labelId: null })).toBe(false)
  })
})

describe("backup", () => {
  it("round-trips notes and rejects a Keep file", () => {
    const notes = [note({ id: "n", title: "Hi", text: "There", keepKey: "k" })]
    const backup = exportBackup(notes, labels, { theme: "dark", view: "list" }, new Date("2026-11-21T00:00:00Z"))
    const parsed = parseBackup(JSON.parse(JSON.stringify(backup)))
    expect("backup" in parsed && parsed.backup.notes[0]?.title).toBe("Hi")
    expect("backup" in parsed && parsed.backup.settings).toEqual({ theme: "dark", view: "list" })
    const keep = parseBackup({ title: "x", textContent: "y", userEditedTimestampUsec: 1 })
    expect(keep).toEqual({
      error: "This looks like a Google Keep file. Use Import from Google Keep.",
    })
  })

  it("merges by id and label name", () => {
    const current = [note({ id: "a", title: "Stay" })]
    const incoming = exportBackup(
      [note({ id: "a", title: "Duplicate" }), note({ id: "b", title: "New", labelIds: ["remote"] })],
      [{ id: "remote", name: "Home", createdAt: 2 }],
      { theme: "light", view: "grid" },
    )
    const merged = mergeBackup(current, labels, incoming)
    expect(merged.addedNotes).toBe(1)
    expect(merged.addedLabels).toBe(0)
    expect(merged.notes.find((item) => item.id === "b")?.labelIds).toEqual(["l1"])
  })
})

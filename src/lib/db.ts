import { openDB, type IDBPDatabase } from "idb"
import type { Label, Note, Settings } from "@/types"

interface MetaRow {
  key: string
  value: Settings
}

interface NotesDB {
  notes: { key: string; value: Note }
  labels: { key: string; value: Label }
  meta: { key: string; value: MetaRow }
}

const DB_NAME = "notes"
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<NotesDB>> | null = null

export function getDb(): Promise<IDBPDatabase<NotesDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NotesDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes", { keyPath: "id" })
        if (!db.objectStoreNames.contains("labels")) db.createObjectStore("labels", { keyPath: "id" })
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" })
      },
    }).catch((error: unknown) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

export async function loadDatabase(): Promise<{
  notes: Note[]
  labels: Label[]
  settings: Settings | null
}> {
  const db = await getDb()
  const [notes, labels, settingsRow] = await Promise.all([
    db.getAll("notes"),
    db.getAll("labels"),
    db.get("meta", "settings"),
  ])
  return { notes, labels, settings: settingsRow?.value ?? null }
}

export async function putNote(note: Note): Promise<void> {
  const db = await getDb()
  await db.put("notes", note)
}

export async function putNotes(notes: Note[]): Promise<void> {
  const db = await getDb()
  const tx = db.transaction("notes", "readwrite")
  for (const note of notes) tx.store.put(note)
  await tx.done
}

export async function deleteNoteRow(id: string): Promise<void> {
  const db = await getDb()
  await db.delete("notes", id)
}

export async function deleteNoteRows(ids: string[]): Promise<void> {
  const db = await getDb()
  const tx = db.transaction("notes", "readwrite")
  for (const id of ids) tx.store.delete(id)
  await tx.done
}

export async function putLabel(label: Label): Promise<void> {
  const db = await getDb()
  await db.put("labels", label)
}

export async function deleteLabelRow(id: string): Promise<void> {
  const db = await getDb()
  await db.delete("labels", id)
}

export async function putSettings(settings: Settings): Promise<void> {
  const db = await getDb()
  await db.put("meta", { key: "settings", value: settings })
}

export async function replaceDatabase(
  notes: Note[],
  labels: Label[],
  settings: Settings | null,
): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(["notes", "labels", "meta"], "readwrite")
  await Promise.all([tx.objectStore("notes").clear(), tx.objectStore("labels").clear()])
  for (const note of notes) tx.objectStore("notes").put(note)
  for (const label of labels) tx.objectStore("labels").put(label)
  if (settings) tx.objectStore("meta").put({ key: "settings", value: settings })
  await tx.done
}

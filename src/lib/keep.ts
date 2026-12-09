import JSZip from "jszip"
import { normalizeColor } from "@/lib/colors"
import { createId } from "@/lib/id"
import { TRASH_RETENTION_MS } from "@/lib/notes"
import type { ChecklistItem, Label, Note } from "@/types"

export interface KeepImportResult {
  imported: number
  duplicates: number
  labelsCreated: number
  imagesSkipped: number
  otherAttachmentsSkipped: number
  htmlSkipped: number
  unrecognized: number
  emptySkipped: number
  trashExtended: number
  linksKept: number
  textMerged: number
  errors: { file: string; message: string }[]
}

export interface KeepImportBuild {
  notes: Note[]
  labels: Label[]
  result: KeepImportResult
}

interface ParsedNote {
  note: Note
  labelNames: string[]
  trashExtended: boolean
  linksKept: number
  textMerged: boolean
  images: number
  otherAttachments: number
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|heic|bmp)$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

export function timestampToMs(value: unknown, fallback: number): number {
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return timestampToMs(parsed, fallback)
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return fallback
  // Takeout timestamps are microseconds (~1.7e15 in 2026). Milliseconds are ~1.7e12.
  if (value > 1e14) return Math.round(value / 1000)
  return Math.round(value)
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "true"
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function isKeepShape(value: Record<string, unknown>): boolean {
  return [
    "title",
    "textContent",
    "textContentHtml",
    "listContent",
    "isPinned",
    "isArchived",
    "isTrashed",
    "userEditedTimestampUsec",
    "createdTimestampUsec",
  ].some((key) => key in value)
}

function attachmentCounts(value: unknown): { images: number; other: number } {
  if (!Array.isArray(value)) return { images: 0, other: 0 }
  let images = 0
  let other = 0
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const mime = typeof entry.mimetype === "string" ? entry.mimetype : ""
    const path = typeof entry.filePath === "string" ? entry.filePath : ""
    if (mime.startsWith("image/") || IMAGE_EXT.test(path) || (!mime && !path)) {
      images += 1
    } else if (mime || path) {
      other += 1
    }
  }
  return { images, other }
}

function annotationLines(value: unknown, existing: string): { lines: string[]; kept: number } {
  if (!Array.isArray(value)) return { lines: [], kept: 0 }
  const lines: string[] = []
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const url = typeof entry.url === "string" ? entry.url.trim() : ""
    if (!url || existing.includes(url)) continue
    const title = typeof entry.title === "string" ? entry.title.trim() : ""
    lines.push(title ? `${title}\n${url}` : url)
  }
  return { lines, kept: lines.length }
}

function listItems(value: unknown): { text: string; checked: boolean }[] | null {
  if (!Array.isArray(value)) return null
  return value.map((entry) => {
    if (!isRecord(entry)) return { text: "", checked: false }
    const text =
      typeof entry.text === "string"
        ? entry.text
        : htmlToText(typeof entry.textHtml === "string" ? entry.textHtml : "")
    return { text, checked: flag(entry.isChecked) }
  })
}

function labelNamesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const names: string[] = []
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.name !== "string") continue
    const name = entry.name.trim()
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

export function parseKeepDocument(
  value: unknown,
  fileName: string,
  now: number,
): { parsed: ParsedNote } | { error: string } | { skip: "unrecognized" | "empty" | "backup" } {
  if (!isRecord(value)) return { skip: "unrecognized" }
  if (value.format === "notes-backup") return { skip: "backup" }
  if (!isKeepShape(value)) return { skip: "unrecognized" }

  const editedMs = timestampToMs(value.userEditedTimestampUsec, now)
  const createdMs = timestampToMs(value.createdTimestampUsec, editedMs)
  let title = typeof value.title === "string" ? value.title.trim() : ""
  const plain =
    typeof value.textContent === "string"
      ? value.textContent
      : typeof value.textContentHtml === "string"
        ? htmlToText(value.textContentHtml)
        : ""
  const items = listItems(value.listContent)
  const useList = items != null && items.length > 0
  const links = annotationLines(value.annotations, plain)
  const attachments = attachmentCounts(value.attachments)
  const names = labelNamesOf(value.labels)
  const baseName = fileName.split("/").pop()?.replace(/\.json$/i, "") ?? ""

  if (!title && !plain.trim() && !(items ?? []).some((item) => item.text.trim()) && attachments.images + attachments.other > 0) {
    title = baseName
  }

  const hasContent =
    title.length > 0 ||
    plain.trim().length > 0 ||
    (items ?? []).some((item) => item.text.trim()) ||
    names.length > 0 ||
    flag(value.isPinned) ||
    attachments.images + attachments.other > 0
  if (!hasContent) return { skip: "empty" }

  let text = plain
  let checklist: ChecklistItem[] = []
  let textMerged = false
  if (useList && items) {
    const prepend = plain
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0)
    textMerged = prepend.length > 0
    const linkItems = links.lines
    const combined = [
      ...prepend.map((line) => ({ text: line, checked: false })),
      ...items,
      ...linkItems.map((line) => ({ text: line, checked: false })),
    ]
    checklist = combined.map((item, index) => ({
      id: createId(),
      text: item.text,
      checked: item.checked,
      sortKey: index,
    }))
    text = ""
  } else if (links.lines.length > 0) {
    text = [plain.trimEnd(), ...links.lines].filter((part) => part.trim()).join("\n\n")
  }

  const trashed = flag(value.isTrashed)
  let trashedAt: number | null = null
  let trashExtended = false
  if (trashed) {
    if (now - editedMs >= TRASH_RETENTION_MS) {
      trashedAt = now
      trashExtended = true
    } else {
      trashedAt = editedMs
    }
  }

  const type = useList ? "checklist" : "text"
  const keepKey = `${createdMs}|${title}|${type}|${text}|${checklist.map((item) => `${item.checked ? "1" : "0"}:${item.text}`).join("|")}`

  const note: Note = {
    id: createId(),
    type,
    title,
    text,
    items: checklist,
    color: normalizeColor(value.color),
    pinned: flag(value.isPinned),
    archived: flag(value.isArchived),
    trashed,
    trashedAt,
    labelIds: [],
    sortKey: 0,
    createdAt: createdMs,
    updatedAt: editedMs,
    checklistCollapsed: checklist.some((item) => item.checked),
    keepKey,
  }

  return {
    parsed: {
      note,
      labelNames: names,
      trashExtended,
      linksKept: links.kept,
      textMerged,
      images: attachments.images,
      otherAttachments: attachments.other,
    },
  }
}

export function parseLabelsTxt(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function assignSortKeys(notes: Note[], existing: Note[]): void {
  const active = (note: Note) => note.pinned && !note.archived && !note.trashed
  const floor = (predicate: (note: Note) => boolean) =>
    existing.filter(predicate).reduce((min, note) => Math.min(min, note.sortKey), 0)
  const newestFirst = notes.slice().sort((a, b) => b.updatedAt - a.updatedAt)
  const pinCount = newestFirst.filter(active).length
  let pin = floor(active) - pinCount
  let other = floor((note) => !active(note)) - (newestFirst.length - pinCount)
  const keys = new Map<string, number>()
  for (const note of newestFirst) {
    if (active(note)) {
      keys.set(note.id, pin)
      pin += 1
    } else {
      keys.set(note.id, other)
      other += 1
    }
  }
  for (const note of notes) note.sortKey = keys.get(note.id) ?? 0
}

export function buildKeepImport(
  documents: { name: string; value: unknown }[],
  labelTexts: string[],
  extras: { html: number; images: number; other: number; errors: { file: string; message: string }[] },
  existingNotes: Note[],
  existingLabels: Label[],
  now = Date.now(),
): KeepImportBuild {
  const result: KeepImportResult = {
    imported: 0,
    duplicates: 0,
    labelsCreated: 0,
    imagesSkipped: extras.images,
    otherAttachmentsSkipped: extras.other,
    htmlSkipped: extras.html,
    unrecognized: 0,
    emptySkipped: 0,
    trashExtended: 0,
    linksKept: 0,
    textMerged: 0,
    errors: extras.errors.slice(),
  }
  const labels = existingLabels.map((label) => ({ ...label }))
  const byName = new Map(labels.map((label) => [label.name, label]))
  const ensureLabel = (name: string) => {
    const found = byName.get(name)
    if (found) return found
    const created: Label = { id: createId(), name, createdAt: now }
    labels.push(created)
    byName.set(name, created)
    result.labelsCreated += 1
    return created
  }
  for (const text of labelTexts) {
    for (const name of parseLabelsTxt(text)) ensureLabel(name)
  }

  const seen = new Set(
    existingNotes.map((note) => note.keepKey).filter((key): key is string => !!key),
  )
  const notes: Note[] = []
  for (const document of documents) {
    let value = document.value
    if (typeof value === "string") {
      try {
        value = JSON.parse(value.replace(/^\uFEFF/, "")) as unknown
      } catch (error) {
        result.errors.push({
          file: document.name,
          message: error instanceof Error ? error.message : "Invalid JSON",
        })
        continue
      }
    }
    const parsed = parseKeepDocument(value, document.name, now)
    if ("skip" in parsed) {
      if (parsed.skip === "backup") {
        result.errors.push({
          file: document.name,
          message: "This is a Notes backup. Use Import backup instead.",
        })
      } else if (parsed.skip === "empty") result.emptySkipped += 1
      else result.unrecognized += 1
      continue
    }
    if ("error" in parsed) {
      result.errors.push({ file: document.name, message: parsed.error })
      continue
    }
    const { note } = parsed.parsed
    if (note.keepKey && seen.has(note.keepKey)) {
      result.duplicates += 1
      result.imagesSkipped += parsed.parsed.images
      result.otherAttachmentsSkipped += parsed.parsed.otherAttachments
      continue
    }
    if (note.keepKey) seen.add(note.keepKey)
    note.labelIds = parsed.parsed.labelNames.map((name) => ensureLabel(name).id)
    notes.push(note)
    result.imported += 1
    result.imagesSkipped += parsed.parsed.images
    result.otherAttachmentsSkipped += parsed.parsed.otherAttachments
    result.linksKept += parsed.parsed.linksKept
    result.trashExtended += parsed.parsed.trashExtended ? 1 : 0
    result.textMerged += parsed.parsed.textMerged ? 1 : 0
  }
  assignSortKeys(notes, existingNotes)
  return { notes, labels, result }
}

function baseName(path: string): string {
  return path.split("/").pop() ?? path
}

function isHtml(name: string): boolean {
  return name.toLowerCase().endsWith(".html") || name.toLowerCase().endsWith(".htm")
}

function isJson(name: string, type = ""): boolean {
  return name.toLowerCase().endsWith(".json") || type.includes("json")
}

function isZip(name: string, type = ""): boolean {
  return name.toLowerCase().endsWith(".zip") || type.includes("zip")
}

function isLabels(name: string): boolean {
  return baseName(name).toLowerCase() === "labels.txt"
}

async function payloadsFromZip(data: ArrayBuffer, zipName: string): Promise<{
  documents: { name: string; value: string }[]
  labelTexts: string[]
  html: number
  images: number
  other: number
  errors: { file: string; message: string }[]
}> {
  const zip = await JSZip.loadAsync(data)
  const documents: { name: string; value: string }[] = []
  const labelTexts: string[] = []
  let html = 0
  let images = 0
  let other = 0
  const errors: { file: string; message: string }[] = []
  const entries = Object.values(zip.files).filter((file) => !file.dir && !file.name.includes("__MACOSX"))
  for (const file of entries) {
    const name = file.name
    try {
      if (isLabels(name)) {
        labelTexts.push(await file.async("string"))
      } else if (isJson(name)) {
        documents.push({ name, value: await file.async("string") })
      } else if (isHtml(name)) {
        html += 1
      } else if (IMAGE_EXT.test(name)) {
        images += 1
      } else if (isZip(name)) {
        other += 1
      } else {
        other += 1
      }
    } catch (error) {
      errors.push({
        file: `${zipName}/${name}`,
        message: error instanceof Error ? error.message : "Could not read file",
      })
    }
  }
  return { documents, labelTexts, html, images, other, errors }
}

export async function readKeepFiles(
  files: File[],
  existingNotes: Note[],
  existingLabels: Label[],
  now = Date.now(),
): Promise<KeepImportBuild> {
  const documents: { name: string; value: string }[] = []
  const labelTexts: string[] = []
  let html = 0
  let looseImages = 0
  const errors: { file: string; message: string }[] = []

  for (const file of files) {
    try {
      if (isZip(file.name, file.type)) {
        if (file.size > 200 * 1024 * 1024) {
          errors.push({
            file: file.name,
            message:
              "This zip is over 200 MB. Export only Keep in Google Takeout, or zip the Keep folder, and try again.",
          })
          continue
        }
        const zip = await payloadsFromZip(await file.arrayBuffer(), file.name)
        documents.push(...zip.documents)
        labelTexts.push(...zip.labelTexts)
        html += zip.html
        errors.push(...zip.errors)
      } else if (isLabels(file.name)) {
        labelTexts.push(await file.text())
      } else if (isJson(file.name, file.type)) {
        documents.push({ name: file.name, value: await file.text() })
      } else if (isHtml(file.name)) {
        html += 1
      } else if (IMAGE_EXT.test(file.name)) {
        looseImages += 1
      }
    } catch (error) {
      errors.push({
        file: file.name,
        message: error instanceof Error ? error.message : "Could not read file",
      })
    }
  }

  // Pictures named inside note JSON are counted while parsing. Loose image
  // files are counted here. Zip image files are not added again.
  return buildKeepImport(
    documents,
    labelTexts,
    { html, images: looseImages, other: 0, errors },
    existingNotes,
    existingLabels,
    now,
  )
}

export function describeKeepImport(result: KeepImportResult): string[] {
  const lines = [
    result.imported === 1 ? "Imported 1 note." : `Imported ${result.imported} notes.`,
  ]
  if (result.labelsCreated > 0) {
    lines.push(
      result.labelsCreated === 1
        ? "Created 1 label."
        : `Created ${result.labelsCreated} labels.`,
    )
  }
  if (result.duplicates > 0) {
    lines.push(
      result.duplicates === 1
        ? "Skipped 1 note that was already imported."
        : `Skipped ${result.duplicates} notes that were already imported.`,
    )
  }
  lines.push(
    result.imagesSkipped > 0
      ? `Skipped ${result.imagesSkipped} image${result.imagesSkipped === 1 ? "" : "s"}. Pictures stay in the Takeout folder and are not copied into notes.`
      : "Images are not imported. If a note only had a picture, its title and labels were kept.",
  )
  if (result.otherAttachmentsSkipped > 0) {
    lines.push(
      `Skipped ${result.otherAttachmentsSkipped} other attachment${result.otherAttachmentsSkipped === 1 ? "" : "s"}.`,
    )
  }
  if (result.htmlSkipped > 0) {
    lines.push(
      `Ignored ${result.htmlSkipped} HTML ${result.htmlSkipped === 1 ? "copy" : "copies"}. Keep writes a JSON file and an HTML file for each note; the JSON is used.`,
    )
  }
  if (result.linksKept > 0) {
    lines.push(
      result.linksKept === 1
        ? "Kept 1 link preview as text."
        : `Kept ${result.linksKept} link previews as text.`,
    )
  }
  if (result.trashExtended > 0) {
    lines.push(
      `${result.trashExtended} ${result.trashExtended === 1 ? "note was" : "notes were"} already past Keep's 30-day trash window. ${result.trashExtended === 1 ? "It is" : "They are"} in trash with a fresh 30 days so nothing disappears on arrival.`,
    )
  }
  if (result.textMerged > 0) {
    lines.push(
      `${result.textMerged} ${result.textMerged === 1 ? "note had" : "notes had"} both text and a checklist. The text was added as checklist items.`,
    )
  }
  if (result.emptySkipped > 0) {
    lines.push(
      `Skipped ${result.emptySkipped} empty ${result.emptySkipped === 1 ? "note" : "notes"}.`,
    )
  }
  if (result.unrecognized > 0) {
    lines.push(
      `Skipped ${result.unrecognized} ${result.unrecognized === 1 ? "file that wasn't" : "files that weren't"} Keep notes.`,
    )
  }
  for (const error of result.errors) {
    lines.push(`${error.file}: ${error.message}`)
  }
  return lines
}

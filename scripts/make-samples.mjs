import { mkdir, writeFile } from "node:fs/promises"
import JSZip from "jszip"

const usec = (iso) => new Date(iso).getTime() * 1000

const notes = {
  "Weekend ideas.json": {
    color: "YELLOW",
    isTrashed: false,
    isPinned: true,
    isArchived: false,
    title: "Weekend ideas",
    textContent: "Walk in the park.\nTry a new soup recipe.",
    textContentHtml: "<p>Walk in the park.</p>",
    userEditedTimestampUsec: usec("2026-11-18T18:30:00Z"),
    createdTimestampUsec: usec("2026-11-02T15:04:00Z"),
    labels: [{ name: "Ideas" }],
  },
  "Shopping.json": {
    color: "TEAL",
    isTrashed: false,
    isPinned: true,
    isArchived: false,
    title: "Shopping",
    listContent: [
      { text: "Oat milk", textHtml: "<p>Oat milk</p>", isChecked: false },
      { text: "Eggs", textHtml: "<p>Eggs</p>", isChecked: false },
      { text: "Bread", textHtml: "<p>Bread</p>", isChecked: true },
      { text: "Coffee", textHtml: "<p>Coffee</p>", isChecked: false },
    ],
    userEditedTimestampUsec: usec("2026-11-20T13:12:00Z"),
    createdTimestampUsec: usec("2026-11-10T09:00:00Z"),
    labels: [{ name: "Shopping" }],
  },
  "Packing list.json": {
    color: "PURPLE",
    isTrashed: false,
    isPinned: false,
    isArchived: false,
    title: "Packing list",
    listContent: [
      { text: "Charger", isChecked: true },
      { text: "Notebook", isChecked: false },
      { text: "Socks", isChecked: false },
    ],
    userEditedTimestampUsec: usec("2026-11-12T20:00:00Z"),
    createdTimestampUsec: usec("2026-08-01T16:00:00Z"),
    labels: [{ name: "Errands" }],
  },
  "Library hold.json": {
    color: "CERULEAN",
    isTrashed: false,
    isPinned: false,
    isArchived: true,
    title: "Library hold",
    textContent: "Pick up the reserved book on Tuesday.",
    userEditedTimestampUsec: usec("2026-09-14T17:45:00Z"),
    createdTimestampUsec: usec("2026-09-01T11:00:00Z"),
    labels: [{ name: "Reading" }],
  },
  "Guest network.json": {
    color: "RED",
    isTrashed: false,
    isPinned: false,
    isArchived: false,
    title: "Guest network",
    textContent: "example-network\nexample-password",
    userEditedTimestampUsec: usec("2019-02-14T11:03:25.722Z"),
  },
  "Soup.json": {
    color: "GREEN",
    isTrashed: false,
    isPinned: false,
    isArchived: false,
    title: "Soup",
    textContent: "Onion, carrots, and broth.",
    annotations: [
      {
        source: "WEBLINK",
        title: "Simple soup",
        url: "https://example.com/soup",
        description: "A link preview stored with the note.",
      },
    ],
    userEditedTimestampUsec: usec("2026-10-20T19:10:00Z"),
    createdTimestampUsec: usec("2026-10-20T19:02:00Z"),
    labels: [{ name: "Ideas" }],
  },
  "Photo note.json": {
    color: "ORANGE",
    isTrashed: false,
    isPinned: false,
    isArchived: false,
    title: "Photo note",
    textContent: "A picture was attached in the export folder.",
    attachments: [{ filePath: "photo.jpg", mimetype: "image/jpeg" }],
    userEditedTimestampUsec: usec("2026-11-05T08:20:00Z"),
    createdTimestampUsec: usec("2026-11-05T08:12:00Z"),
    labels: [{ name: "Errands" }],
  },
  "Plants.json": {
    color: "DEFAULT",
    isTrashed: false,
    isPinned: false,
    isArchived: false,
    title: "",
    textContent: "Water the plants.",
    userEditedTimestampUsec: usec("2026-11-19T07:40:00Z"),
    createdTimestampUsec: usec("2026-11-19T07:40:00Z"),
  },
  "Draft list.json": {
    color: "GRAY",
    isTrashed: true,
    isPinned: false,
    isArchived: false,
    title: "Draft list",
    textContent: "One\nTwo",
    userEditedTimestampUsec: usec("2026-11-16T12:00:00Z"),
    createdTimestampUsec: usec("2026-11-01T12:00:00Z"),
  },
  "Old list.json": {
    color: "BROWN",
    isTrashed: true,
    isPinned: false,
    isArchived: false,
    title: "Old list",
    textContent: "Example",
    userEditedTimestampUsec: usec("2026-10-01T12:00:00Z"),
    createdTimestampUsec: usec("2026-06-01T12:00:00Z"),
  },
  "Seasonal tasks.json": {
    color: "PINK",
    isTrashed: false,
    isPinned: false,
    isArchived: true,
    title: "Seasonal tasks",
    listContent: [
      { text: "Store the coats", isChecked: true },
      { text: "Buy gloves", isChecked: false },
    ],
    userEditedTimestampUsec: usec("2026-03-02T14:00:00Z"),
    createdTimestampUsec: usec("2026-02-11T14:00:00Z"),
    labels: [{ name: "Errands" }],
  },
}

await mkdir("samples/keep", { recursive: true })
const zip = new JSZip()
const folder = zip.folder("Takeout/Keep")
for (const [name, note] of Object.entries(notes)) {
  const json = JSON.stringify(note, null, 2)
  await writeFile(`samples/keep/${name}`, json)
  folder?.file(name, json)
  folder?.file(name.replace(/\.json$/, ".html"), "<!DOCTYPE html><title>ignored</title>")
}
const labels = "Ideas\nShopping\nReading\nErrands\n"
await writeFile("samples/keep/Labels.txt", labels)
folder?.file("Labels.txt", labels)
folder?.file("photo.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
zip.file("Takeout/archive_browser.html", "<html>takeout index</html>")
const bytes = await zip.generateAsync({ type: "nodebuffer" })
await writeFile("samples/keep-takeout.zip", bytes)
console.log(`Wrote ${Object.keys(notes).length} notes and samples/keep-takeout.zip`)

import JSZip from "jszip"
import { describe, expect, it } from "vitest"
import { buildKeepImport, describeKeepImport, parseKeepDocument, readKeepFiles, timestampToMs } from "@/lib/keep"
import type { Note } from "@/types"

const NOW = Date.parse("2026-11-21T12:00:00Z")

describe("Keep Takeout", () => {
  it("converts microseconds and accepts millisecond timestamps", () => {
    expect(timestampToMs(1633075428176000, 0)).toBe(1633075428176)
    expect(timestampToMs(1633075428176, 0)).toBe(1633075428176)
  })

  it("maps a real text note, including an older export without createdTimestampUsec", () => {
    const parsed = parseKeepDocument(
      {
        color: "DEFAULT",
        isTrashed: false,
        isPinned: true,
        isArchived: false,
        textContent: "some content",
        title: "note title",
        userEditedTimestampUsec: 1518606205722000,
        labels: [{ name: "Personal" }],
      },
      "note title.json",
      NOW,
    )
    expect("parsed" in parsed).toBe(true)
    if (!("parsed" in parsed)) return
    expect(parsed.parsed.note).toMatchObject({
      type: "text",
      title: "note title",
      text: "some content",
      pinned: true,
      color: "DEFAULT",
      createdAt: 1518606205722,
      updatedAt: 1518606205722,
    })
    expect(parsed.parsed.labelNames).toEqual(["Personal"])
  })

  it("maps checklists, CERULEAN, lowercase colors, and link previews", () => {
    const parsed = parseKeepDocument(
      {
        title: "Groceries",
        color: "teal",
        isPinned: true,
        isArchived: false,
        isTrashed: false,
        listContent: [
          { textHtml: "<p>Apples</p>", text: "Apples", isChecked: false },
          { text: "Milk", isChecked: true },
        ],
        annotations: [{ source: "WEBLINK", title: "Market", url: "https://example.com/market", description: "" }],
        userEditedTimestampUsec: 1649291142757000,
        createdTimestampUsec: 1649290000000000,
        labels: [{ name: "Home" }],
      },
      "Groceries.json",
      NOW,
    )
    if (!("parsed" in parsed)) throw new Error("expected a note")
    expect(parsed.parsed.note.type).toBe("checklist")
    expect(parsed.parsed.note.color).toBe("TEAL")
    expect(parsed.parsed.note.items.map((item) => [item.text, item.checked])).toEqual([
      ["Apples", false],
      ["Milk", true],
      ["Market\nhttps://example.com/market", false],
    ])
    const cerulean = parseKeepDocument(
      {
        title: "Library hold",
        color: "CERULEAN",
        textContent: "Tuesday",
        isArchived: true,
        isPinned: false,
        isTrashed: false,
        userEditedTimestampUsec: 1700000000000000,
      },
      "Library hold.json",
      NOW,
    )
    if (!("parsed" in cerulean)) throw new Error("expected cerulean")
    expect(cerulean.parsed.note.color).toBe("CERULEAN")
    expect(cerulean.parsed.note.archived).toBe(true)
    const alias = parseKeepDocument({ title: "Blue", color: "DARK_BLUE", textContent: "x", userEditedTimestampUsec: 1700000000000000 }, "b.json", NOW)
    if (!("parsed" in alias)) throw new Error("expected alias")
    expect(alias.parsed.note.color).toBe("CERULEAN")
  })

  it("skips images, extends old trash, and skips duplicate imports", () => {
    const doc = {
      title: "Desk",
      color: "ORANGE",
      textContent: "Lamp and chair",
      isTrashed: false,
      isPinned: false,
      isArchived: false,
      attachments: [{ filePath: "desk.jpg", mimetype: "image/jpeg" }],
      userEditedTimestampUsec: 1720000000000000,
      createdTimestampUsec: 1710000000000000,
    }
    const first = buildKeepImport([{ name: "Desk.json", value: doc }], ["Projects\nHome"], { html: 1, images: 0, other: 0, errors: [] }, [], [], NOW)
    expect(first.result.imported).toBe(1)
    expect(first.result.imagesSkipped).toBe(1)
    expect(first.result.labelsCreated).toBe(2)
    expect(first.result.htmlSkipped).toBe(1)
    expect(first.notes[0]?.title).toBe("Desk")
    const second = buildKeepImport(
      [{ name: "Desk.json", value: doc }],
      [],
      { html: 0, images: 0, other: 0, errors: [] },
      first.notes,
      first.labels,
      NOW,
    )
    expect(second.result.duplicates).toBe(1)
    expect(second.result.imported).toBe(0)

    const oldTrash = buildKeepImport(
      [
        {
          name: "Scratch.json",
          value: {
            title: "Scratch",
            textContent: "42",
            color: "GRAY",
            isTrashed: true,
            isPinned: false,
            isArchived: false,
            userEditedTimestampUsec: Date.parse("2026-10-01T00:00:00Z") * 1000,
          },
        },
      ],
      [],
      { html: 0, images: 0, other: 0, errors: [] },
      [],
      [],
      NOW,
    )
    expect(oldTrash.result.trashExtended).toBe(1)
    expect(oldTrash.notes[0]?.trashedAt).toBe(NOW)
    expect(describeKeepImport(oldTrash.result).join(" ")).toMatch(/image/i)
  })

  it("reads a Takeout zip with Keep JSON, HTML twins, and Labels.txt", async () => {
    const zip = new JSZip()
    const folder = zip.folder("Takeout/Keep")
    folder?.file(
      "Wifi.json",
      JSON.stringify({
        color: "RED",
        isTrashed: false,
        isPinned: false,
        isArchived: false,
        textContent: "example-network",
        title: "Guest network",
        userEditedTimestampUsec: 1547500000000000,
      }),
    )
    folder?.file("Wifi.html", "<html>ignore</html>")
    folder?.file("Labels.txt", "Home\nProjects\n")
    folder?.file("desk.jpg", "not-a-real-image")
    const bytes = await zip.generateAsync({ type: "arraybuffer" })
    const file = new File([bytes], "takeout.zip", { type: "application/zip" })
    const built = await readKeepFiles([file], [], [], NOW)
    expect(built.notes.map((note: Note) => note.title)).toEqual(["Guest network"])
    expect(built.notes[0]?.color).toBe("RED")
    expect(built.notes[0]?.createdAt).toBe(1547500000000)
    expect(built.labels.map((label) => label.name).sort()).toEqual(["Home", "Projects"])
    expect(built.result.htmlSkipped).toBe(1)
    expect(built.result.imagesSkipped).toBe(0)
  })
})

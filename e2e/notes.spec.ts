import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"

test.describe.configure({ mode: "serial" })

let page: Page

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    serviceWorkers: "allow",
  })
  page = await context.newPage()
  await page.goto("/notes/")
  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map((registration) => registration.unregister()))
    await indexedDB.deleteDatabase("notes")
  })
  await page.reload()
  await expect(page.getByRole("button", { name: "Take a note…" })).toBeVisible()
})

test.afterAll(async () => {
  await page.context().close()
})

async function createText(title: string, body: string) {
  await page.getByRole("button", { name: "Take a note…" }).click()
  await page.getByLabel("Title").fill(title)
  await page.getByLabel("Note").fill(body)
  await page.getByRole("button", { name: "Close", exact: true }).click()
  await expect(page.getByRole("heading", { name: title })).toBeVisible()
}

test("creates, edits, pins, colors, and labels a note", async () => {
  await expect(page.locator("main")).toHaveAttribute("data-columns", "2")
  await createText("Market run", "Buy oat milk")
  await page.getByRole("heading", { name: "Market run" }).click()
  await page.getByLabel("Note").fill("Buy oat milk and bread")
  await page.getByRole("button", { name: "Background color" }).click()
  await page.getByRole("option", { name: "Yellow" }).click()
  await page.getByRole("button", { name: "Labels" }).click()
  await page.getByLabel("New label").fill("Errands")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByRole("button", { name: "Errands" })).toBeVisible()
  await page.getByRole("button", { name: "Pin" }).click()
  await expect(page.getByText("Saved")).toBeVisible()
  await page.getByRole("button", { name: "Close", exact: true }).click()

  const card = page.locator("article", { hasText: "Market run" })
  await expect(card).toHaveAttribute("data-color", "YELLOW")
  await expect(card).toHaveAttribute("data-pinned", "true")
  await expect(page.getByRole("heading", { name: "Pinned" })).toBeVisible()
  await card.getByRole("button", { name: "Errands" }).click()
  await expect(page.getByRole("heading", { name: "Errands", level: 1 })).toBeVisible()
  await page.getByRole("button", { name: "Clear" }).click()
})

test("converts text to a checklist, checks, reorders, and collapses items", async () => {
  await page.getByRole("button", { name: "Take a note…" }).click()
  await page.getByLabel("Title").fill("Packing")
  await page.getByLabel("Note").fill("Charger\nNotebook\nSocks")
  await page.getByRole("button", { name: "Checklist" }).click()
  await expect(page.getByLabel("Checklist item").nth(0)).toHaveValue("Charger")
  await page.getByRole("checkbox", { name: "Check item" }).nth(2).click()
  await page.getByRole("button", { name: /checked item/ }).click()
  const socks = page.getByLabel("Checklist item").nth(2)
  await expect(socks).toHaveValue("Socks")
  const handles = page.getByRole("button", { name: "Drag to reorder item" })
  await handles.nth(0).dragTo(handles.nth(1), { steps: 20 })
  await expect(page.getByLabel("Checklist item").first()).toHaveValue("Notebook")
  // dnd-kit swallows the click that ends a drag, so the next click is the real one.
  await page.getByLabel("Title").click()
  await page.getByRole("button", { name: "Text note" }).click()
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue(/Notebook/)
  await page.getByRole("button", { name: "Close", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Packing" })).toBeVisible()
})

test("switches to a single column and scrolls without reordering", async () => {
  await page.getByRole("button", { name: "Switch to list" }).click()
  await expect(page.locator("main")).toHaveAttribute("data-columns", "1")
  const before = await page.locator("article h2").allTextContents()
  const card = page.locator("article", { hasText: "Market run" })
  const box = await card.boundingBox()
  expect(box).toBeTruthy()
  const client = await page.context().newCDPSession(page)
  const x = Math.round(box!.x + box!.width / 2)
  const y = Math.round(box!.y + 36)
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  })
  for (let step = 1; step <= 6; step += 1) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - step * 20, id: 1 }],
    })
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await expect.poll(async () => page.locator("article h2").allTextContents()).toEqual(before)
  await page.getByRole("button", { name: "Switch to grid" }).click()
  await expect(page.locator("main")).toHaveAttribute("data-columns", "2")
})

test("drags a note by its handle to reorder", async () => {
  await createText("Alpha", "First card")
  await createText("Beta", "Second card")
  const before = await page.locator("article h2").allTextContents()
  const handle = page.getByRole("button", { name: "Drag to reorder Beta" })
  const target = page.locator("article", { hasText: "Alpha" })
  await handle.dragTo(target, { steps: 20 })
  await expect.poll(async () => page.locator("article h2").allTextContents()).not.toEqual(before)
  await page.getByRole("heading", { name: "Notes", level: 1 }).click()
})

test("archives, trashes, restores, and empties trash", async () => {
  await page.getByRole("heading", { name: "Alpha" }).click()
  await page.getByRole("button", { name: "Archive" }).click()
  await expect(page.getByRole("heading", { name: "Alpha" })).toHaveCount(0)
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Archive", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible()
  await page.getByRole("button", { name: "Unarchive" }).click()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Notes", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Alpha" })).toBeVisible()

  await page.getByRole("heading", { name: "Beta" }).click()
  await page.getByRole("button", { name: "Delete" }).click()
  await page.getByRole("button", { name: "Move to trash" }).click()
  await expect(page.getByRole("heading", { name: "Beta" })).toHaveCount(0)
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Trash", exact: true }).click()
  await expect(page.getByText(/Deletes in \d+ days/)).toBeVisible()
  await page.getByRole("button", { name: "Restore" }).click()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Notes", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Beta" })).toBeVisible()

  await page.getByRole("heading", { name: "Beta" }).click()
  await page.getByRole("button", { name: "Delete" }).click()
  await page.getByRole("button", { name: "Move to trash" }).click()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Trash", exact: true }).click()
  await page.getByRole("button", { name: "Empty trash" }).click()
  await page.getByRole("button", { name: "Empty trash" }).last().click()
  await expect(page.getByRole("heading", { name: "Trash is empty" })).toBeVisible()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Notes", exact: true }).click()
})

test("searches titles and note content", async () => {
  await page.getByRole("button", { name: "Search" }).click()
  await page.getByLabel("Search notes").fill("oat milk")
  await expect(page.getByRole("heading", { name: "Market run" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Packing" })).toHaveCount(0)
  await page.getByRole("button", { name: "Close search" }).click()
})

test("imports a Keep Takeout zip and a backup round-trip", async () => {
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.locator('input[aria-label="Google Keep files"]').setInputFiles("samples/keep-takeout.zip")
  await expect(page.getByRole("dialog")).toContainText("Imported")
  await expect(page.getByRole("dialog")).toContainText(/Skipped 1 image/)
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page.getByRole("heading", { name: "Shopping" })).toBeVisible()
  await expect(page.locator("article", { hasText: "Photo note" })).toBeVisible()

  await page.getByRole("button", { name: "Search" }).click()
  await page.getByLabel("Search notes").fill("library hold")
  await expect(page.getByText("Archived", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Close search" }).click()

  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Trash", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Draft list" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Old list" })).toBeVisible()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Dark" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await page.getByRole("button", { name: "Light" }).click()
  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "Export backup" }).click()
  const download = await downloadPromise
  const backupPath = await download.path()
  expect(backupPath).toBeTruthy()
  const backup = JSON.parse(readFileSync(backupPath!, "utf8")) as { notes: { title: string }[] }
  expect(backup.notes.some((note) => note.title === "Shopping")).toBe(true)
  await page.getByRole("button", { name: "Close menu" }).click()

  await page.getByRole("button", { name: "Main menu" }).click()
  await page.locator('input[aria-label="Notes backup"]').setInputFiles(backupPath!)
  await page.getByRole("button", { name: "Replace notes" }).click()
  await expect(page.getByText("Backup replaced the notes on this device")).toBeVisible()
  await page.getByRole("button", { name: "Main menu" }).click()
  await page.getByRole("button", { name: "Notes", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Shopping" })).toBeVisible()
})

test("manifest and service worker stay scoped to /notes/", async () => {
  const manifest = await page.evaluate(async () => {
    const response = await fetch("/notes/manifest.json")
    return response.json()
  })
  expect(manifest).toMatchObject({
    id: "/notes/",
    start_url: "/notes/",
    scope: "/notes/",
  })
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/notes/")
    return registration?.active?.state === "activated"
  })
  const scopes = await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations()
    return registrations.map((registration) => registration.scope)
  })
  expect(scopes.every((scope) => scope.endsWith("/notes/"))).toBe(true)
  expect(scopes.some((scope) => scope.endsWith("/notes/"))).toBe(true)
})

test("reloads offline with notes still available", async () => {
  await page.reload()
  await expect(page.getByRole("heading", { name: "Shopping" })).toBeVisible()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByRole("heading", { name: "Shopping" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Take a note…" })).toBeVisible()
  await page.screenshot({ path: "test-results/offline-notes.png", fullPage: true })
})

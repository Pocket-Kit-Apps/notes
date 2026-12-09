import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:41783",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 41783 --strictPort",
    url: "http://127.0.0.1:41783/notes/",
    reuseExistingServer: true,
    timeout: 30_000,
  },
})

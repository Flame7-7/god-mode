import { chromium } from "playwright"
import { spawn } from "node:child_process"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
const port = 4197
const server = spawn(process.execPath, ["apps/server/src/server.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    DB_PATH: ":memory:",
    LLM_PROVIDER: "mock",
  },
  stdio: "inherit",
})
let browser
try {
  const path = "C:/Program Files/Google/Chrome/Application/chrome.exe"
  browser = await chromium.launch({
    executablePath: existsSync(path) ? path : undefined,
    args: ["--enable-unsafe-swiftshader"],
  })
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.setDefaultTimeout(14000)
  const url = "http://127.0.0.1:" + port
  for (let n = 0; n < 40; n++) {
    try {
      await fetch(url)
      break
    } catch {
      await new Promise((r) => setTimeout(r, 250))
    }
  }
  await page.goto(url)
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click()
  await click("Pause")
  await page.locator(".map canvas").waitFor()
  await click("Villagers")
  await page.locator(".item").first().click()
  await page.getByText("Memories").waitFor()
  await click("Chronicle")
  await click("The well is poisoned")
  await page.locator("form button").click()
  await page.getByText("Intervention", { exact: true }).first().waitFor()
  await click("Single step")
  await click("2×")
  await page.waitForTimeout(2300)
  await click("Pause")
  const form = await page.locator("form").boundingBox()
  assert.ok(form.y + form.height < 830)
  await page.screenshot({ path: "preview.png" })
  await click("Rumours")
  await page.locator("summary").waitFor()
  await page.locator(".branch .branch").first().waitFor()
  await click("Fork timeline")
  await page.locator(".split").waitFor()
  await click("A healer arrives with an antidote")
  await page.locator("form button").click()
  await page.getByText("Clean well", { exact: true }).waitFor()
  await page.getByText("Poisoned well", { exact: true }).waitFor()
  await page.screenshot({ path: "compare.png" })
  await click("Keep B")
  await page.locator(".split").waitFor({ state: "hidden" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "mobile.png", fullPage: true })
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log("Browser checks passed")
} finally {
  await browser?.close()
  server.kill()
}

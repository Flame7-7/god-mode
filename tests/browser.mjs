import { chromium } from "playwright"
import { spawn } from "node:child_process"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
const port = 4197
const demo = process.argv.includes("--demo")
const remote = process.env.DEMO_URL
const server = remote
  ? null
  : spawn(
      process.execPath,
      demo
        ? [
            "node_modules/vite/bin/vite.js",
            "preview",
            "--outDir",
            "dist/demo",
            "--port",
            String(port),
            "--host",
            "127.0.0.1",
            "--strictPort",
          ]
        : ["apps/server/src/server.ts"],
      {
        env: {
          ...process.env,
          PORT: String(port),
          VITE_TEST_PORT: String(port + 20000),
          DB_PATH: ":memory:",
          LLM_PROVIDER: "mock",
        },
        stdio: "inherit",
      },
    )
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
  if (demo) page.on("websocket", () => errors.push("Unexpected WebSocket"))
  const url = remote || "http://127.0.0.1:" + port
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
  if (demo) {
    await page.locator("input[type=range]").press("Home")
    await click("Fork timeline")
    await page.getByText("Tick 0 · 0 villagers differ").waitFor()
    await click("Keep A")
    await page.reload()
    await click("Pause")
    assert.equal(await page.locator(".story").count(), 0)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: "mobile.png", fullPage: true })
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log("Browser checks passed")
} finally {
  await browser?.close()
  server?.kill()
}

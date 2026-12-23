import { existsSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { loadEnvFile } from "node:process"
if (!existsSync("node_modules/.package-lock.json")) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "ci", "--no-audit", "--no-fund"],
    { stdio: "inherit" },
  )
  if (result.status !== 0) process.exit(result.status ?? 1)
}
if (existsSync(".env")) loadEnvFile(".env")
await import("../apps/server/src/server.ts")

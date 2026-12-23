import { createServer } from "node:http"
import { createServer as vite } from "vite"
import { WebSocketServer } from "ws"
import { Session } from "./session.ts"
import { createWorld } from "../../../packages/engine/src/world.ts"
import type { Live, View } from "../../../packages/shared/src/live.ts"
import { z } from "zod"

const port = Number(process.env.PORT || 4173)
const dev = await vite({
  server: {
    fs: { deny: ["**/.env*", "**/*.sqlite*", "**/.git/**", "**/*.{crt,pem}"] },
    middlewareMode: true,
    hmr: process.env.VITE_TEST_PORT
      ? { port: Number(process.env.VITE_TEST_PORT), host: "127.0.0.1" }
      : false,
  },
  appType: "spa",
})
const server = createServer((req, res) => dev.middlewares(req, res))
const sockets = new WebSocketServer({
  server,
  maxPayload: 4096,
  verifyClient: ({
    origin,
    req,
  }: {
    origin: string
    req: import("node:http").IncomingMessage
  }) =>
    origin === "http://" + req.headers.host &&
    ["localhost", "127.0.0.1"].includes(req.headers.host?.split(":")[0] ?? ""),
})
import { DatabaseSync } from "node:sqlite"
import { Cache, provider } from "./provider.ts"
const db = new DatabaseSync(process.env.DB_PATH || "god-mode.sqlite")
const session = new Session(
  provider(),
  Number(process.env.MAX_LLM_CALLS_PER_TICK ?? 4),
)
session.cache = new Cache(db)
function fresh(): View {
  return {
    world: createWorld(Number(process.env.WORLD_SEED ?? 42)),
    feed: [
      { tick: 0, name: "Bramblewick", text: "20 villagers begin their day." },
    ],
  }
}
import { Timeline } from "./history.ts"
const timeline = new Timeline(db, session, fresh())
const live: Live = {
  head: timeline.cursors[0].head,
  views: timeline.views,
  speed: 1,
  calls: 0,
  tokens: 0,
  limit: session.limit,
  provider: process.env.LLM_PROVIDER || "mock",
  fallbacks: 0,
  hits: 0,
}
function send() {
  live.views = timeline.views
  live.head = timeline.cursors[0].head
  const data = JSON.stringify(live)
  for (const s of sockets.clients)
    if (s.readyState === 1 && s.bufferedAmount < 500000) s.send(data)
}
async function step(input?: string, target = 0) {
  live.calls = await timeline.step(input, target)
  live.fallbacks = session.totals.fallbacks
  live.hits = session.totals.hits
  live.tokens = session.totals.estimatedTokens
}
const command = z.strictObject({
  fork: z.number().int().nonnegative().optional(),
  target: z.number().int().min(0).max(1).optional(),
  keep: z.number().int().min(0).max(1).optional(),
  speed: z
    .union([z.literal(0), z.literal(1), z.literal(2), z.literal(5)])
    .optional(),
  input: z.string().trim().min(1).max(500).optional(),
  step: z.boolean().optional(),
  reset: z.boolean().optional(),
})
let chain = Promise.resolve()
function queue(fn: () => Promise<void>) {
  chain = chain
    .then(async () => {
      delete live.error
      await fn()
    })
    .catch((e) => {
      console.error(e)
      live.error = "Could not apply command"
      live.speed = 0
    })
    .then(send)
  return chain
}
sockets.on("connection", (s) => {
  send()
  s.on("message", (data) => {
    const parsed = command.safeParse(
      String(data).startsWith("{") ? safeJSON(String(data)) : null,
    )
    if (!parsed.success) return
    const c = parsed.data
    queue(async () => {
      if (c.fork !== undefined) {
        timeline.fork(c.fork)
        live.speed = 0
        live.calls = 0
      }
      if (c.keep !== undefined) timeline.keep(c.keep)
      if (c.reset) {
        timeline.reset(fresh())
        live.calls = 0
        live.speed = 1
      }
      if (c.speed !== undefined) live.speed = c.speed
      if (c.input || c.step) await step(c.input, c.target)
    })
  })
})
function safeJSON(s: string) {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}
async function loop() {
  if (sockets.clients.size && live.speed)
    await queue(async () => {
      if (live.speed) await step()
    })
  setTimeout(loop, 250 / (live.speed || 2))
}
server.listen(port, "127.0.0.1", () => {
  console.log("God Mode http://127.0.0.1:" + port)
  loop()
})

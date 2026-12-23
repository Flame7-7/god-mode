import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { DatabaseSync } from "node:sqlite"
import { Cache, provider } from "../apps/server/src/provider.ts"
import { Session } from "../apps/server/src/session.ts"
import { createWorld } from "../packages/engine/src/world.ts"

for (const kind of ["ollama", "openai-compatible"])
  test(kind + " HTTP contract, token counts, cache and timeout", async () => {
    let calls = 0
    const server = createServer(async (req, res) => {
      calls++
      let data = ""
      for await (const chunk of req) data += chunk
      const body = JSON.parse(data)
      assert.equal(body.model, "test")
      assert.equal(req.headers.authorization, "Bearer test")
      assert.equal(
        req.url,
        kind === "ollama" ? "/api/chat" : "/chat/completions",
      )
      assert.equal(body.stream, false)
      const message = {
        content: JSON.stringify({
          speech: "I see him.",
          intent: "observe",
          reason: "Visitor",
          confidence: 1,
        }),
      }
      res.end(
        JSON.stringify({
          message,
          prompt_eval_count: 10,
          eval_count: 3,
          choices: [{ message }],
          usage: { total_tokens: 13 },
        }),
      )
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const addr = server.address()
    assert.ok(addr && typeof addr !== "string")
    const db = new DatabaseSync(":memory:")
    try {
      const env = {
        LLM_PROVIDER: kind,
        LLM_MODEL: "test",
        LLM_API_KEY: "test",
        LLM_BASE_URL: "http://127.0.0.1:" + addr.port,
      }
      const run = (timeout = "2000", seed = 42) => {
        const s = new Session(provider({ ...env, LLM_TIMEOUT_MS: timeout }))
        s.cache = new Cache(db)
        return s.step(createWorld(seed), "A prophet arrives")
      }
      const first = await run()
      assert.equal(first.stats.estimatedTokens, 13)
      const second = await run()
      assert.equal(second.stats.hits, 1)
      assert.equal(calls, 1)
      assert.deepEqual(second.world, first.world)
      assert.equal((await run("0", 47)).stats.fallbacks, 1)
    } finally {
      server.closeAllConnections()
      server.close()
      db.close()
    }
  })

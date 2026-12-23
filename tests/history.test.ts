import { test } from "node:test"
import assert from "node:assert/strict"
import { Timeline } from "../apps/server/src/history.ts"
import { DatabaseSync } from "node:sqlite"
import { Session } from "../apps/server/src/session.ts"
import { createWorld } from "../packages/engine/src/world.ts"

test("fork any tick, replay original free, persist and resume independent branches", async () => {
  const db = new DatabaseSync(":memory:")
  const s = new Session(),
    start = { world: createWorld(), feed: [] }
  const t = new Timeline(db, s, start)
  const frames = [start as (typeof t.views)[number]]
  for (let i = 0; i < 55; i++) {
    await t.step(i === 3 ? "The well is poisoned" : undefined)
    frames.push(t.views[0])
  }
  const calls = s.totals.calls
  t.fork(13)
  assert.deepEqual(t.views[0], frames[13])
  assert.deepEqual(t.views[0], t.views[1])
  assert.notEqual(t.views[0].world.villagers[0], t.views[1].world.villagers[0])
  assert.equal(calls, s.totals.calls)
  await assert.rejects(t.step("edit the past", 0))
  for (let i = 14; i <= 55; i++) {
    assert.ok(
      (await t.step(
        i === 14 ? "A healer arrives with an antidote" : undefined,
        1,
      )) <= 4,
    )
    assert.deepEqual(t.views[0], frames[i])
  }
  assert.equal(t.views[0].world.poisoned, true)
  assert.equal(t.views[1].world.poisoned, false)
  const restored = new Timeline(db, new Session(), start)
  assert.deepEqual(restored.views, t.views)
  assert.equal(restored.session.totals.calls, 0)
  restored.keep(1)
  restored.fork(1)
  for (let i = 0; i < 54; i++) await restored.step()
  assert.deepEqual(restored.views[0], t.views[1])
  db.close()
})
test("unchanged branches match with one shared call budget", async () => {
  const db = new DatabaseSync(":memory:")
  const t = new Timeline(db, new Session(), { world: createWorld(), feed: [] })
  t.fork(0)
  for (let i = 0; i < 36; i++) {
    assert.ok((await t.step()) <= 4)
    assert.deepEqual(t.views[0], t.views[1])
  }
  db.close()
})

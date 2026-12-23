import { test } from "node:test"
import assert from "node:assert/strict"
import {
  createWorld,
  distance,
  interpret,
} from "../packages/engine/src/world.ts"
import { advance, planTick } from "../packages/engine/src/tick.ts"
import { mock, Session } from "../apps/server/src/session.ts"

test("20 unique villagers, 19 relationships each and seed-dependent traits", () => {
  const a = createWorld()
  assert.equal(new Set(a.villagers.map((v) => v.id)).size, 20)
  assert.ok(
    a.villagers.every((v) => Object.keys(v.relationships).length === 19),
  )
  assert.notDeepEqual(a.villagers, createWorld(43).villagers)
})

test("independent sessions and recorded decisions reproduce every tick", async () => {
  const left = new Session(),
    right = new Session()
  let a = createWorld(7),
    b = createWorld(7)
  for (let i = 0; i < 128; i++) {
    const input =
      i === 0
        ? "The well is poisoned"
        : i === 65
          ? "A healer arrives with an antidote"
          : undefined
    const before = structuredClone(a)
    const x = await left.step(a, input),
      y = await right.step(b, input)
    assert.deepEqual(a, before)
    assert.deepEqual(x, y)
    assert.deepEqual(
      advance(before, JSON.parse(JSON.stringify(x.decisions)), input),
      x.world,
    )
    a = x.world
    b = y.world
  }
})

test("limits actual calls, falls back for overflow and caches responses", async () => {
  let calls = 0
  const s = new Session({
    id: "spy",
    async generate(r) {
      calls++
      return mock.generate(r)
    },
  })
  const w = createWorld()
  const a = await s.step(w, "The well is poisoned")
  assert.equal(calls, 4)
  assert.equal(a.stats.fallbacks, 2)
  assert.ok(a.stats.estimatedTokens > 0)
  const replay = await s.step(w, "The well is poisoned")
  assert.equal(replay.stats.hits, 4)
  assert.equal(replay.stats.estimatedTokens, 0)
  assert.deepEqual(a.world, replay.world)
  assert.equal(calls, 4)
  assert.throws(() => new Session(mock, 5))
})

test("malformed JSON, invalid fields, incompatible intents and errors all use rules", async () => {
  const valid = { intent: "chat", confidence: 1, speech: "Hello", reason: "Hi" }
  for (const raw of [
    "oops",
    "{}",
    JSON.stringify(valid),
    JSON.stringify({ ...valid, intent: "warn", confidence: 2 }),
    null,
  ]) {
    const s = new Session({
      id: "broken",
      async generate() {
        if (!raw) throw Error("offline")
        return raw
      },
    })
    const result = await s.step(createWorld(), "The well is poisoned")
    assert.equal(result.stats.fallbacks, 6)
    assert.ok(result.decisions.every((d) => d.origin === "fallback"))
  }
})

test("witnesses avoid poison while an uninformed villager gets sick, then recovers", async () => {
  const s = new Session()
  let w = createWorld()
  const outsider = w.villagers[6]
  outsider.position = { x: 12, y: 14 }
  outsider.needs.thirst = w.villagers[0].needs.thirst = 95
  w = (await s.step(w, "The well is poisoned")).world
  assert.equal(w.villagers[0].destination, "river")
  assert.equal(w.villagers[6].beliefs.length, 0)
  for (let i = 0; i < 4; i++) w = (await s.step(w)).world
  assert.equal(w.villagers[6].needs.health, 75)
  w = (await s.step(w, "A healer arrives with an antidote")).world
  assert.equal(w.villagers[6].needs.health, 100)
  assert.equal(w.poisoned, false)
  assert.equal(w.visitors.length, 1)
})

test("physical effects follow the event and negated poisoning stays narrative", async () => {
  const session = new Session()
  const w = createWorld()
  assert.equal(interpret(w, "The well is not poisoned").kind, "narrative")
  const fire = await session.step(w, "A fire at the well")
  assert.equal(fire.world.villagers[0].needs.health, 70)
  assert.equal(fire.world.villagers[7].needs.health, 100)
  const feast = await session.step(w, "A banquet at the well")
  assert.ok(feast.world.villagers[0].needs.hunger < 1)
})
test("visitor and unknown events preserve location and proximity", async () => {
  const w = createWorld()
  const result = await new Session().step(w, "A prophet arrives")
  assert.equal(result.world.events[0].location, "shrine")
  assert.ok(result.decisions.length > 0)
  assert.equal(result.world.visitors.length, 1)
  const event = interpret(w, "The river turns silver")
  assert.equal(event.kind, "narrative")
  assert.equal(event.location, "river")
  assert.throws(() => interpret(w, "  "))
})

test("movement, meals, work and sleep require no calls", async () => {
  const s = new Session()
  const w = createWorld()
  w.tick = 1
  const [a, b] = w.villagers
  a.needs.hunger = 90
  a.position = { ...w.locations.market }
  const day = (await s.step(w)).world
  assert.equal(day.villagers[0].needs.hunger, 0)
  assert.equal(day.villagers[1].action, "work")
  assert.equal(distance(b.position, day.villagers[1].position), 1)
  w.tick = 841
  b.position = { ...w.locations[b.home] }
  const night = (await s.step(w)).world
  assert.equal(night.villagers[1].action, "sleep")
  assert.ok(night.villagers[1].needs.energy > b.needs.energy)
  assert.equal(s.totals.calls, 0)
})

test("conversations stay local and update memory and familiarity", async () => {
  const w = createWorld()
  const [r] = planTick(w)
  assert.ok(r.kind === "conversation")
  const a = w.villagers.find((v) => v.id === r.speaker)!
  const index = w.villagers.findIndex((v) => v.id === r.listener)
  const b = w.villagers[index]
  assert.ok(distance(a.position, b.position) <= 2)
  const result = await new Session().step(w)
  const after = result.world.villagers[index]
  assert.equal(after.memories[0].source, a.id)
  assert.ok(
    after.relationships[a.id].familiarity > b.relationships[a.id].familiarity,
  )
})

test("a full day with inference disabled keeps needs bounded and routines running", async () => {
  const session = new Session(mock, 0)
  let world = createWorld()
  const actions = new Set<string>()
  for (let i = 0; i < 1440; i++) {
    world = (await session.step(world)).world
    for (const v of world.villagers) {
      if (!distance(v.position, world.locations[v.destination]))
        actions.add(v.action)
      assert.ok(Object.values(v.needs).every((n) => n >= 0 && n <= 100))
      assert.ok(v.memories.length <= 40)
    }
  }
  for (const action of ["eat", "drink", "work", "sleep"])
    assert.ok(actions.has(action))
  assert.equal(session.totals.calls, 0)
})

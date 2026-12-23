import { test } from "node:test"
import assert from "node:assert/strict"
import { Session } from "../apps/server/src/session.ts"
import { createWorld, distance } from "../packages/engine/src/world.ts"
for (const at of [0, 40])
  test(
    "local rumour spread with traceable mutations at tick " + at,
    async () => {
      const s = new Session()
      let world = createWorld()
      for (let i = 0; i < at + 75; i++) {
        const result = await s.step(
          world,
          i === at ? "The well is poisoned" : undefined,
        )
        for (const { request: r } of result.decisions)
          if (r.kind === "conversation" && r.claim) {
            const pos = (name: string) =>
              world.villagers.find((v) => v.name === name)!.position
            assert.ok(distance(pos(r.speaker), pos(r.listener)) <= 2)
          }
        world = result.world
      }
      const event = world.events[0]
      const seen = new Set<string>()
      for (const n of event.nodes) {
        assert.ok(!seen.has(n.listener))
        if (n.source !== "self") assert.ok(seen.has(n.source))
        seen.add(n.listener)
      }
      assert.ok(seen.size >= 12, "heard by " + seen.size)
      assert.ok(event.nodes.some((n) => n.mutated))
      assert.ok(
        event.nodes.some(
          (n) => n.source !== "self" && !event.witnesses.includes(n.source),
        ),
      )
    },
  )

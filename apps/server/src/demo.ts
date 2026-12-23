import { createWorld } from "../../../packages/engine/src/world.ts"
import { Session } from "./session.ts"

const session = new Session()
let world = createWorld(Number(process.env.WORLD_SEED ?? 42))
const input = process.argv.slice(2).join(" ") || "The well is poisoned"
console.log(
  `GOD MODE   •   Seed ${world.seed}   •   20 villagers   •   Mock\n> ${input}`,
)
for (let tick = 0; tick < 96; tick++) {
  const result = await session.step(world, tick === 0 ? input : undefined)
  world = result.world
  if (!tick) {
    const event = world.events[0]
    console.log(
      `${event.kind} at ${event.location} | Witnesses: ${event.witnesses.join(", ") || "none"}`,
    )
  }
  if (tick < 17)
    for (const { request, reply, origin } of result.decisions) {
      const target =
        request.kind === "conversation" ? " to " + request.listener : ""
      console.log(
        `[${tick}] ${request.speaker}${target} (${origin}): ${reply.speech}`,
      )
    }
  if (result.stats.calls && tick <= 16)
    console.log(
      `  Calls ${result.stats.calls}/${session.limit} | ~${result.stats.estimatedTokens} tokens`,
    )
  for (const v of world.villagers) {
    if (v.action === "drink" && v.needs.thirst === 0)
      console.log(
        `[${tick}] ${v.name} drank at the ${v.destination} (health ${v.needs.health}). ${v.reason}`,
      )
  }
}
console.log("After 96 ticks", session.totals)

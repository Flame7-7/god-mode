import type {
  Action,
  Decision,
  Place,
  Request,
  Villager,
  World,
} from "../../shared/src/model.ts"
import { distance, interpret, random } from "./world.ts"

const clamp = (n: number) => Math.max(0, Math.min(100, n))

// Prefer recent news. Each villager hears each story at most once.
function news(world: World, v: Villager) {
  for (let j = world.events.length - 1; j >= 0; j--) {
    const event = world.events[j]
    if (world.tick - event.tick > 240) break
    const claim = v.beliefs.find(
      (b) => b.eventId === event.id && b.confidence >= 0.5,
    )
    if (!claim || event.nodes.length >= world.villagers.length) continue
    const target = world.villagers
      .filter(
        (p) =>
          p.action !== "sleep" &&
          !p.beliefs.some((b) => b.eventId === event.id),
      )
      .sort(
        (a, b) =>
          distance(v.position, a.position) - distance(v.position, b.position),
      )[0]
    if (target) return { claim, target }
  }
}

function routine(world: World, v: Villager) {
  const n = v.needs
  const minute = (480 + world.tick) % 1440
  n.hunger = clamp(n.hunger + 0.23)
  n.thirst = clamp(n.thirst + 0.43)
  n.social = clamp(n.social + 0.14)
  n.energy = clamp(n.energy - 0.075)

  function choose(action: Action, destination: Place, reason: string) {
    Object.assign(v, { action, destination, reason })
  }
  if (n.thirst >= 70) {
    const warning = v.beliefs.findLast(
      (b) =>
        b.confidence >= 0.5 &&
        world.events.some(
          (e) =>
            e.id === b.eventId &&
            (e.effects.includes("poison") || e.effects.includes("purify")),
        ),
    )
    const unsafe =
      warning &&
      world.events
        .find((e) => e.id === warning.eventId)
        ?.effects.includes("poison")
    choose(
      "drink",
      unsafe ? "river" : "well",
      unsafe
        ? `Thirsty. Avoiding well because of ${warning.source}: ${warning.claim}`
        : "Thirsty. Using the village well.",
    )
  } else if (n.hunger >= 70)
    choose("eat", "market", "Hungry. Looking for food.")
  else if (
    minute >= 1320 ||
    minute < 360 ||
    n.energy < 15 ||
    (v.action === "sleep" && n.energy < 65)
  )
    choose("sleep", v.home, "Resting at home")
  else if (n.social >= 75) choose("socialize", "tavern", "Seeking company")
  else if (minute < 1080)
    choose("work", v.workplace, `Day shift as ${v.occupation}`)
  else choose("rest", v.home, "Off duty")

  const site = world.locations[v.destination]
  const phase = Math.floor((world.tick + v.name.charCodeAt(0)) / 10)
  const target =
    v.action === "work" && world.tick > 20
      ? {
          x: Math.min(23, site.x + [0, 1, 0, -1][phase % 4]),
          y: site.y + [0, 1, 0, -1][(phase + 1) % 4],
        }
      : site
  const p = v.position
  const message =
    v.action === "work" && v.personality.sociability > 0.25
      ? news(world, v)
      : undefined
  if (message) {
    const dest = message.target.position
    v.action = "socialize"
    v.reason =
      "Looking for " + message.target.name + " to share " + message.claim.claim
    if (distance(p, dest) > 2) {
      if (p.x !== dest.x) p.x += Math.sign(dest.x - p.x)
      else p.y += Math.sign(dest.y - p.y)
    }
    return
  }
  if (p.x !== target.x) p.x += Math.sign(target.x - p.x)
  else if (p.y !== target.y) p.y += Math.sign(target.y - p.y)
  if (distance(p, target)) return

  switch (v.action) {
    case "eat":
      n.hunger = 0
      break
    case "sleep":
      n.energy = clamp(n.energy + 0.6)
      break
    case "rest":
      n.energy = clamp(n.energy + 0.2)
      break
    case "socialize":
      n.social = 20
      break
    case "work":
      n.energy = clamp(n.energy - 0.015)
      break
    case "drink":
      n.thirst = 0
      if (v.destination === "well" && world.poisoned) {
        n.health = clamp(n.health - 25)
        v.memories.push({
          tick: world.tick,
          source: "self",
          description: "Felt ill after drinking well water.",
        })
      }
  }
}

export function planTick(world: World, input?: string): Request[] {
  const requests: Request[] = []
  const context = (v: Villager) => ({
    tick: world.tick,
    seed: world.seed,
    speaker: v.id,
    memories: structuredClone(v.memories.slice(-3)),
    beliefs: structuredClone(v.beliefs.slice(-3)),
    personality: { ...v.personality },
  })
  if (input !== undefined) {
    const event = interpret(world, input)
    for (const v of world.villagers) {
      if (event.witnesses.includes(v.id))
        requests.push({ ...context(v), kind: "reaction", event })
    }
  } else if (
    world.tick % 2 === 0 &&
    world.events.length &&
    world.tick - world.events.at(-1)!.tick >= 5
  ) {
    const used = new Set<string>()
    for (const v of world.villagers) {
      if (used.has(v.id) || v.action === "sleep") continue
      const message = news(world, v)
      if (
        !message ||
        used.has(message.target.id) ||
        distance(v.position, message.target.position) > 2
      )
        continue
      requests.push({
        ...context(v),
        kind: "conversation",
        listener: message.target.id,
        subject: v.workplace,
        claim: { ...message.claim },
      })
      used.add(v.id)
      used.add(message.target.id)
      if (requests.length === 2) break
    }
  }
  if (input === undefined && !requests.length && world.tick % 8 === 0) {
    const lottery = { rngState: world.rngState }
    const available = world.villagers.filter((v) => v.action !== "sleep")
    while (available.length > 1 && requests.length < 2) {
      const [v] = available.splice(
        Math.floor(random(lottery) * available.length),
        1,
      )
      const i = available.findIndex(
        (other) => distance(other.position, v.position) <= 2,
      )
      if (i < 0) continue
      const [listener] = available.splice(i, 1)
      requests.push({
        ...context(v),
        kind: "conversation",
        listener: listener.id,
        subject: v.workplace,
      })
    }
  }
  return requests
}

// Replaying these inputs requires neither a provider nor a clock.
export function advance(
  world: World,
  decisions: Decision[],
  input?: string,
): World {
  const next = structuredClone(world)
  const event = input === undefined ? undefined : interpret(next, input)
  if (event) {
    next.events.push(event)
    if (event.effects.includes("poison")) next.poisoned = true
    if (event.effects.includes("purify")) next.poisoned = false
    if (event.effects.includes("arrival")) next.visitors.push(event.id)
    for (const v of next.villagers) {
      if (!event.witnesses.includes(v.id)) continue
      const n = v.needs
      for (const effect of event.effects)
        switch (effect) {
          case "heal":
            n.health = 100
            break
          case "injury":
            n.health = clamp(n.health - 30)
            break
          case "fatigue":
            n.energy = clamp(n.energy - 50)
            break
          case "feast":
            n.hunger = 0
            break
          case "hunger":
            n.hunger = 100
            break
          case "thirst":
            n.thirst = 100
            break
        }
    }
  }
  for (const { request, reply } of decisions) {
    const v = next.villagers.find((person) => person.id === request.speaker)!
    if (request.kind === "reaction" && event) {
      v.beliefs.push({
        eventId: event.id,
        claim: event.description,
        confidence: reply.confidence,
        source: "self",
        tick: world.tick,
      })
      event.nodes.push({ ...v.beliefs.at(-1)!, listener: v.id, mutated: false })
      v.memories.push({
        tick: world.tick,
        description: event.description,
        source: "self",
        eventId: event.id,
      })
    } else if (request.kind === "conversation") {
      const listener = next.villagers.find(
        (person) => person.id === request.listener,
      )!
      if (request.claim) {
        const parent = request.claim
        const story = next.events.find((e) => e.id === parent.eventId)!
        const trust = listener.relationships[v.id].trust
        const confidence = Math.max(
          0,
          Math.min(
            1,
            0.58 * parent.confidence +
              0.15 * reply.confidence +
              0.26 * trust +
              0.13 -
              0.21 * listener.personality.skepticism,
          ),
        )
        const belief = {
          eventId: story.id,
          claim: reply.speech,
          confidence,
          source: v.id,
          tick: world.tick,
        }
        listener.beliefs.push(belief)
        story.nodes.push({
          ...belief,
          listener: listener.id,
          mutated: reply.speech !== parent.claim,
        })
      }
      listener.memories.push({
        tick: world.tick,
        source: v.id,
        description: reply.speech,
      })
      v.memories.push({
        tick: world.tick,
        source: "self",
        description: `Told ${listener.name}: ${reply.speech}`,
      })
      for (const [person, other] of [
        [v, listener],
        [listener, v],
      ]) {
        person.needs.social = clamp(person.needs.social - 15)
        const bond = person.relationships[other.id]
        bond.familiarity = Math.min(1, bond.familiarity + 0.03)
      }
    }
  }
  for (const v of next.villagers) {
    routine(next, v)
    v.memories = v.memories.slice(-40)
  }
  random(next)
  next.tick++
  return next
}

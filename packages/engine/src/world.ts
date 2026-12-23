import type {
  Place,
  Point,
  Villager,
  World,
  WorldEvent,
} from "../../shared/src/model.ts"

export function random(state: { rngState: number }) {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0
  return state.rngState / 4294967296
}

export function distance(a: Point, b: Point) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

const names =
  "Mara Finn Iris Theo Ada Rowan Nell Otto Luz Ash Mina Kit Sol Wren Ivy Bram Pip Orla Jin Fern".split(
    " ",
  )
const jobs: [string, Place][] = [
  ["Farmer", "farm"],
  ["Merchant", "market"],
  ["Fisher", "river"],
  ["Innkeeper", "tavern"],
  ["Keeper", "shrine"],
]

export function createWorld(seed = 42): World {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Expected a uint32 seed")
  const world: World = {
    seed,
    rngState: seed,
    tick: 0,
    poisoned: false,
    events: [],
    visitors: [],
    villagers: [],
    locations: {
      well: { x: 12, y: 9 },
      market: { x: 15, y: 9 },
      river: { x: 23, y: 10 },
      farm: { x: 4, y: 11 },
      tavern: { x: 9, y: 8 },
      shrine: { x: 15, y: 5 },
    },
  }
  const roll = () => random(world)
  for (let i = 0; i < 10; i++)
    world.locations[`home${i}`] = { x: 3 + 4 * (i % 5), y: i < 5 ? 2 : 16 }
  world.villagers = names.map((name, i): Villager => {
    const home: Place = `home${i % 10}`
    const [occupation, workplace] = jobs[i % jobs.length]
    const position =
      i < 6
        ? { x: 11 + (i % 3), y: 8 + Math.floor(i / 3) }
        : {
            ...world.locations[home],
            x: world.locations[home].x + Math.floor(i / 10),
          }
    return {
      id: name,
      name,
      position,
      home,
      workplace,
      occupation,
      action: "work",
      destination: workplace,
      reason: "Morning shift",
      personality: {
        curiosity: roll(),
        sociability: roll(),
        skepticism: roll(),
        empathy: roll(),
        courage: roll(),
        honesty: roll(),
      },
      needs: {
        hunger: roll() * 55,
        thirst: roll() * 65,
        energy: 75 + roll() * 25,
        health: 100,
        social: roll() * 60,
      },
      relationships: Object.fromEntries(
        names
          .filter((n) => n !== name)
          .map((n) => [
            n,
            { trust: roll(), affection: roll(), familiarity: roll() },
          ]),
      ),
      memories: [],
      beliefs: [],
    }
  })
  return world
}

// Build an intervention against the world at the beginning of this tick.
export function interpret(world: World, text: string): WorldEvent {
  const description = text.trim()
  if (!description || description.length > 500)
    throw Error("Enter 1–500 characters")
  const words: string[] = description.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const has = (...terms: string[]) => terms.some((t) => words.includes(t))
  const location =
    (Object.keys(world.locations) as Place[]).find((p) => has(p)) ??
    (has("prophet") ? "shrine" : has("antidote", "healer") ? "well" : "market")
  const event: WorldEvent = {
    id: `e${world.events.length + 1}`,
    tick: world.tick,
    description,
    location,
    kind: "narrative",
    effects: [],
    nodes: [],
    color: ["#ff689d", "#74f5ff", "#ffec55", "#b291ff", "#8cfe85"][
      world.events.length % 5
    ],
    witnesses: world.villagers
      .filter((v) => distance(v.position, world.locations[location]) <= 4)
      .map((v) => v.id),
  }
  // A distant incident is spotted by the closest villager when the site is empty.
  if (!event.witnesses.length) {
    const range = (v: Villager) =>
      distance(v.position, world.locations[location])
    event.witnesses.push(
      world.villagers.reduce((a, b) => (range(a) <= range(b) ? a : b)).id,
    )
  }
  if (has("arrives", "appears", "visits")) {
    event.kind = "visitor"
    event.effects.push("arrival")
  }
  if (has("never", "not", "isn", "wasn", "without")) return event
  if (
    has("antidote", "cured", "purified") ||
    (location === "well" && has("safe", "clean"))
  ) {
    event.kind = "healing"
    event.effects.push("heal")
    if (location === "well") event.effects.push("purify")
  } else if (
    location === "well" &&
    has("poison", "poisoned", "contaminated") &&
    !has("not", "never")
  ) {
    event.kind = "contamination"
    event.effects.push("poison")
  }
  if (has("plague", "disease", "fire", "burns", "burning", "infected"))
    event.effects.push("injury")
  if (has("storm", "tornado", "flood", "earthquake"))
    event.effects.push("fatigue")
  if (has("drought")) event.effects.push("thirst")
  if (has("famine", "starvation", "shortage")) event.effects.push("hunger")
  if (
    event.effects.some((e) =>
      ["injury", "fatigue", "thirst", "hunger"].includes(e),
    )
  )
    event.kind = "disaster"
  if (has("feast", "banquet", "harvest")) {
    event.effects.push("feast")
    event.kind = "abundance"
  }
  return event
}

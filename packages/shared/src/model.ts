export type Point = { x: number; y: number }
export type Place =
  "well" | "river" | "market" | "farm" | "shrine" | "tavern" | `home${number}`
export type Action = "eat" | "drink" | "sleep" | "work" | "socialize" | "rest"
export type Personality = Record<
  | "curiosity"
  | "sociability"
  | "skepticism"
  | "empathy"
  | "courage"
  | "honesty",
  number
>
export type Memory = {
  tick: number
  description: string
  source: string
  eventId?: string
}
export type Belief = {
  eventId: string
  claim: string
  confidence: number
  source: string
  tick: number
}
export type Villager = {
  id: string
  name: string
  position: Point
  home: Place
  workplace: Place
  occupation: string
  personality: Personality
  needs: Record<"hunger" | "thirst" | "energy" | "health" | "social", number>
  relationships: Record<
    string,
    { trust: number; affection: number; familiarity: number }
  >
  memories: Memory[]
  beliefs: Belief[]
  action: Action
  destination: Place
  reason: string
}
export type EventKind =
  | "contamination"
  | "healing"
  | "visitor"
  | "narrative"
  | "disaster"
  | "abundance"
export type Transmission = Belief & { listener: string; mutated: boolean }
export type WorldEvent = {
  color: string
  nodes: Transmission[]
  id: string
  tick: number
  description: string
  kind: EventKind
  location: Place
  witnesses: string[]
  effects: (
    | "poison"
    | "purify"
    | "heal"
    | "arrival"
    | "injury"
    | "hunger"
    | "feast"
    | "fatigue"
    | "thirst"
  )[]
}
export type World = {
  seed: number
  rngState: number
  tick: number
  villagers: Villager[]
  locations: Record<Place, Point>
  events: WorldEvent[]
  poisoned: boolean
  visitors: string[]
}
export type Request = {
  tick: number
  seed: number
  speaker: string
  memories: Memory[]
  beliefs: Belief[]
  personality: Personality
} & (
  | { kind: "reaction"; event: WorldEvent }
  | { kind: "conversation"; listener: string; subject: string; claim?: Belief }
)

export type Reply = {
  speech: string
  intent: "warn" | "observe" | "chat"
  confidence: number
  reason: string
}

export function parseReply(value: unknown): Reply | undefined {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 4)
    return
  const { speech, intent, confidence, reason } = value as Record<
    string,
    unknown
  >
  if (typeof speech !== "string" || !speech.trim() || speech.length > 180)
    return
  if (typeof reason !== "string" || !reason.trim() || reason.length > 200)
    return
  if (intent !== "warn" && intent !== "observe" && intent !== "chat") return
  if (
    typeof confidence !== "number" ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  )
    return
  return { speech: speech.trim(), intent, confidence, reason: reason.trim() }
}
export type Decision = {
  request: Request
  reply: Reply
  origin: "provider" | "fallback"
}
export interface Provider {
  id: string
  generate(
    request: Request,
  ): Promise<string | { text: string; tokens?: number }>
}

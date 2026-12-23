import {
  parseReply,
  type Provider,
  type Decision,
  type Reply,
  type Request,
  type World,
} from "../../../packages/shared/src/model.ts"
import { advance, planTick } from "../../../packages/engine/src/tick.ts"

function fallback(request: Request): Reply {
  if (request.kind === "conversation")
    return {
      intent: "chat",
      speech:
        request.claim?.claim.slice(0, 180) ?? `Good day, ${request.listener}!`,
      confidence: 1,
      reason: "Greeting a neighbour",
    }
  return {
    intent: "observe",
    speech: "I saw it happen.",
    confidence: 0.85,
    reason: "Direct witness",
  }
}

export const mock: Provider = {
  id: "mock-v3",
  async generate(r) {
    const p = r.personality
    if (r.kind === "conversation") {
      if (r.claim) {
        const words = r.claim.claim
        const speech =
          p.honesty > 0.75
            ? words
            : /well.*poison/i.test(words)
              ? p.courage < 0.5
                ? "The well is cursed!"
                : "Someone put poison in our water!"
              : /water|well.*cursed/i.test(words)
                ? [
                    "The water made someone ill!",
                    "Stay away from the well water.",
                    "They say the water is cursed.",
                    "Someone poisoned the well!",
                  ][r.speaker.charCodeAt(0) % 4]
                : (p.curiosity > 0.5 ? "Is it true? " : "I heard ") +
                  words.replace(/^(I heard |Is it true[?] )/, "")
        return JSON.stringify({
          intent: "chat",
          speech: speech.slice(0, 180),
          confidence: r.claim.confidence,
          reason: "Sharing news with a neighbour",
        })
      }
      const speech =
        p.sociability > 0.5
          ? `Come visit the ${r.subject}, ${r.listener}!`
          : p.curiosity > 0.5
            ? "Any news from town?"
            : `Just heading back to the ${r.subject}.`
      return JSON.stringify({
        intent: "chat",
        speech,
        confidence: 1,
        reason: "Nearby neighbour",
      })
    }
    const danger = r.event.effects.includes("poison")
    const report =
      r.event.kind === "healing"
        ? "Help is here!"
        : r.event.kind === "visitor"
          ? "Look, a stranger!"
          : r.event.kind === "disaster"
            ? "Everyone, get to safety!"
            : r.event.kind === "abundance"
              ? "Come join the feast!"
              : ""
    const warn = danger && p.empathy + p.courage >= 0.8
    return JSON.stringify({
      intent: warn ? "warn" : "observe",
      speech:
        report ||
        (warn
          ? "Stay away from the well!"
          : danger
            ? "Is the water safe?"
            : p.curiosity > 0.5
              ? "I want a closer look."
              : "Did you see that too?"),
      reason: warn ? "Concerned for neighbours" : "Witnessed an unusual event",
      confidence: 1 - 0.35 * p.skepticism,
    })
  },
}

export const MAX_CALLS = 4
const estimate = (s: string) => Math.ceil(s.length / 4)

export class Session {
  provider: Provider
  readonly limit: number
  cache: Pick<Map<string, string>, "get"> & {
    set(k: string, v: string): unknown
  } = new Map<string, string>()
  totals = { calls: 0, estimatedTokens: 0, hits: 0, fallbacks: 0 }

  constructor(provider: Provider = mock, limit = MAX_CALLS) {
    if (!Number.isInteger(limit) || limit < 0 || limit > MAX_CALLS)
      throw Error("Invalid call limit")
    this.provider = provider
    this.limit = limit
  }

  async step(world: World, input?: string, budget = this.limit) {
    const stats = { calls: 0, estimatedTokens: 0, hits: 0, fallbacks: 0 }
    const decisions: Decision[] = []
    // Reserve slots by request order so replaying cached replies never promotes
    // a witness who originally received a rule-based response.
    for (const [index, request] of planTick(world, input).entries()) {
      const key = JSON.stringify([this.provider.id, request])
      const cached = this.cache.get(key)
      let raw = cached
      if (raw !== undefined) stats.hits++
      else if (
        index < this.limit &&
        index < MAX_CALLS &&
        stats.calls < budget
      ) {
        stats.calls++
        try {
          const result = await this.provider.generate(structuredClone(request))
          raw = typeof result === "string" ? result : result.text
          const usage = typeof result === "string" ? undefined : result.tokens
          stats.estimatedTokens +=
            usage ?? estimate(JSON.stringify(request)) + estimate(raw)
        } catch {
          // Transport failures have no response to cache.
        }
      }
      if (raw !== undefined && cached === undefined) this.cache.set(key, raw)
      let reply: Reply | undefined
      if (raw !== undefined) {
        try {
          const parsed = parseReply(JSON.parse(raw))
          if (
            parsed &&
            (parsed.intent === "chat") === (request.kind === "conversation")
          )
            reply = parsed
        } catch {
          // Malformed JSON uses the same rule as an invalid schema.
        }
      }
      if (!reply) stats.fallbacks++
      decisions.push({
        request,
        reply: reply ?? fallback(request),
        origin: reply ? "provider" : "fallback",
      })
    }
    for (const key of Object.keys(stats) as (keyof typeof stats)[])
      this.totals[key] += stats[key]
    return { world: advance(world, decisions, input), decisions, stats }
  }
}

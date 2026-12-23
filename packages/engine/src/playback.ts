import { advance } from "./tick.ts"
import type { Decision } from "../../shared/src/model.ts"
import type { View } from "../../shared/src/live.ts"

export type RecordTick = { decisions: Decision[]; input?: string }
export function apply(view: View, { decisions, input }: RecordTick): View {
  const tick = view.world.tick,
    world = advance(view.world, decisions, input)
  const feed = view.feed.slice()
  for (const d of decisions)
    feed.unshift({
      tick,
      name: d.request.speaker,
      ...(d.request.kind === "conversation" ? { to: d.request.listener } : {}),
      text: d.reply.speech,
    })
  if (input)
    feed.unshift({
      tick,
      name: "Intervention",
      text: input,
      event: world.events.at(-1)!.id,
    })
  return { world, feed: feed.slice(0, 50) }
}

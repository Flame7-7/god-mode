import { Session, mock } from "../server/src/session.ts"
import { createWorld } from "../../packages/engine/src/world.ts"
import { apply, type RecordTick } from "../../packages/engine/src/playback.ts"
import type { Live, View } from "../../packages/shared/src/live.ts"

type Command = {
  fork?: number
  keep?: number
  reset?: boolean
  target?: number
  speed?: number
  input?: string
  step?: boolean
}
const startView = (): View => ({
  world: createWorld(42),
  feed: [
    { tick: 0, name: "Bramblewick", text: "20 villagers begin their day." },
  ],
})

// Views are immutable. Both branches can share old snapshots and tick records.
class Branch {
  view = startView()
  records: RecordTick[] = []
  snapshots: View[] = [this.view]
  restore(tick: number) {
    if (tick < 0 || tick > this.records.length) throw Error("Unknown tick")
    this.view = this.snapshots[Math.floor(tick / 100)]
    while (this.view.world.tick < tick) this.replay()
  }
  replay() {
    this.view = apply(this.view, this.records[this.view.world.tick])
  }
  fork(tick: number) {
    this.restore(tick)
    const b = new Branch()
    b.view = this.view
    b.records = this.records.slice(0, tick)
    b.snapshots = this.snapshots.slice(0, Math.floor(tick / 100) + 1)
    return b
  }
  async advance(session: Session, remaining: number, input?: string) {
    if (this.view.world.tick < this.records.length) {
      this.replay()
      return 0
    }
    const { decisions, stats } = await session.step(
      this.view.world,
      input,
      remaining,
    )
    const record = { decisions, input }
    this.view = apply(this.view, record)
    this.records.push(record)
    if (this.records.length % 100 === 0) this.snapshots.push(this.view)
    return stats.calls
  }
}
export function start(render: (live: Live) => void) {
  let session = new Session(mock),
    branches = [new Branch()],
    speed = 1,
    calls = 0
  let timer: number,
    closed = false
  function publish(error?: string) {
    if (closed) return
    const { estimatedTokens: tokens, hits, fallbacks } = session.totals
    render({
      views: branches.map((b) => b.view),
      head: branches[0].records.length,
      speed,
      calls,
      limit: session.limit,
      provider: "mock",
      tokens,
      hits,
      fallbacks,
      error,
    })
    clearTimeout(timer)
    if (speed)
      timer = window.setTimeout(
        () => dispatch(document.hidden ? {} : { step: true }),
        250 / speed,
      )
  }
  async function run(c: Command) {
    if (c.reset) {
      branches = [new Branch()]
      session = new Session(mock)
      speed = 1
      calls = 0
    }
    if (c.fork !== undefined) {
      branches = [branches[0], branches[0].fork(c.fork)]
      speed = calls = 0
    }
    if (c.keep !== undefined) {
      const b = branches[c.keep]
      b.restore(b.records.length)
      branches = [b]
    }
    speed = c.speed ?? speed
    if (c.input || c.step) {
      calls = 0
      for (const [i, b] of branches.entries()) {
        calls += await b.advance(
          session,
          session.limit - calls,
          i === (c.target ?? 0) ? c.input : undefined,
        )
      }
    }
    publish()
  }
  let queue = Promise.resolve()
  function dispatch(command: Command) {
    queue = queue
      .then(() => run(command))
      .catch(() => {
        speed = 0
        publish("Could not apply command")
      })
  }
  publish()
  return {
    readyState: 1,
    send(data: unknown) {
      dispatch(JSON.parse(String(data)))
    },
    close() {
      closed = true
      clearTimeout(timer)
    },
  }
}

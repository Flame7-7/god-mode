import { DatabaseSync } from "node:sqlite"
import { createHash } from "node:crypto"
import { advance } from "../../../packages/engine/src/tick.ts"
import type { Decision } from "../../../packages/shared/src/model.ts"
import type { View } from "../../../packages/shared/src/live.ts"
import type { Session } from "./session.ts"

type RecordTick = { decisions: Decision[]; input?: string }
function apply(view: View, { decisions, input }: RecordTick): View {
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
const hash = (v: View) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex")

export class History {
  db: DatabaseSync
  constructor(db: DatabaseSync) {
    this.db = db
    db.exec(`
   PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS branches(id INTEGER PRIMARY KEY,parent INTEGER,start INTEGER);
   CREATE TABLE IF NOT EXISTS snapshots(branch INTEGER,tick INTEGER,data TEXT,PRIMARY KEY(branch,tick));
   CREATE TABLE IF NOT EXISTS ticks(branch INTEGER,tick INTEGER,data TEXT,digest TEXT,PRIMARY KEY(branch,tick));
   CREATE TABLE IF NOT EXISTS active(id INTEGER PRIMARY KEY, data TEXT);
  `)
  }
  create(view: View, parent: number | null = null) {
    const tick = view.world.tick
    const id = Number(
      this.db
        .prepare("INSERT INTO branches(parent,start) VALUES(?,?)")
        .run(parent, tick).lastInsertRowid,
    )
    this.save(id, view)
    return id
  }
  save(id: number, v: View) {
    this.db
      .prepare("INSERT OR REPLACE INTO snapshots VALUES(?,?,?)")
      .run(id, v.world.tick, JSON.stringify(v))
  }
  replay(id: number, v: View): View {
    const row = this.db
      .prepare("SELECT * FROM ticks WHERE branch=? AND tick=?")
      .get(id, v.world.tick)
    if (!row) {
      const b = this.db
        .prepare("SELECT parent,start FROM branches WHERE id=?")
        .get(id)
      if (b?.parent && Number(b.start) > v.world.tick)
        return this.replay(Number(b.parent), v)
      throw Error("Missing tick")
    }
    const next = apply(v, JSON.parse(String(row.data)))
    if (hash(next) !== row.digest)
      throw Error("Replay mismatch at " + v.world.tick)
    return next
  }
  restore(id: number, tick: number): View {
    if (!Number.isSafeInteger(tick) || tick < 0) throw Error("Invalid tick")
    for (;;) {
      const row = this.db
        .prepare(
          "SELECT data FROM snapshots WHERE branch=? AND tick<=? ORDER BY tick DESC LIMIT 1",
        )
        .get(id, tick)
      if (row) {
        let v: View = JSON.parse(String(row.data))
        while (v.world.tick < tick) v = this.replay(id, v)
        return v
      }
      const parent = this.db
        .prepare("SELECT parent FROM branches WHERE id=?")
        .get(id)?.parent
      if (!parent) throw Error("Unknown branch")
      id = Number(parent)
    }
  }
  record(id: number, before: View, record: RecordTick) {
    const v = apply(before, record)
    this.db
      .prepare("INSERT INTO ticks VALUES(?,?,?,?)")
      .run(id, before.world.tick, JSON.stringify(record), hash(v))
    if (v.world.tick % 25 === 0) this.save(id, v)
    return v
  }
}

type Cursor = { id: number; tick: number; head: number }
export class Timeline {
  history: History
  session: Session
  cursors: Cursor[] = []
  views: View[] = []
  constructor(db: DatabaseSync, session: Session, initial: View) {
    this.history = new History(db)
    this.session = session
    const active = db.prepare("SELECT data FROM active WHERE id=1").get()
    if (active) {
      this.cursors = JSON.parse(String(active.data))
      this.views = this.cursors.map((c) => this.history.restore(c.id, c.tick))
      if (this.views[0].world.seed !== initial.world.seed) this.reset(initial)
    } else this.reset(initial)
  }
  persist() {
    this.history.db
      .prepare("INSERT OR REPLACE INTO active VALUES(1,?)")
      .run(JSON.stringify(this.cursors))
  }
  reset(v: View) {
    this.views = [v]
    this.cursors = [{ id: this.history.create(v), tick: 0, head: 0 }]
    this.persist()
  }
  fork(tick: number) {
    const a = this.cursors[0]
    if (tick > a.head) throw Error("Beyond history")
    const v = this.history.restore(a.id, tick)
    const id = this.history.create(v, a.id)
    this.cursors = [
      { ...a, tick },
      { id, tick, head: tick },
    ]
    this.views = [v, structuredClone(v)]
    this.persist()
  }
  keep(index: number) {
    const c = this.cursors[index]
    if (!c) throw Error("No such branch")
    this.views = [this.history.restore(c.id, c.head)]
    this.cursors = [{ ...c, tick: c.head }]
    this.persist()
  }
  async step(input?: string, target = 0) {
    const session = this.session
    if (
      input &&
      (!this.cursors[target] ||
        this.cursors[target].tick < this.cursors[target].head)
    )
      throw Error("Cannot edit a replay")
    let calls = 0
    const records: (RecordTick | null)[] = []
    for (const [i, c] of this.cursors.entries()) {
      if (c.tick < c.head) {
        records.push(null)
        continue
      }
      const text = target === i ? input : undefined
      const result = await session.step(
        this.views[i].world,
        text,
        session.limit - calls,
      )
      calls += result.stats.calls
      records.push({ decisions: result.decisions, input: text })
    }
    const db = this.history.db
    db.exec("BEGIN")
    const prev = this.cursors
    try {
      const next = this.views.map((v, i) => {
        const id = prev[i].id,
          record = records[i]
        return record
          ? this.history.record(id, v, record)
          : this.history.replay(id, v)
      })
      this.cursors = prev.map((c) => ({
        ...c,
        tick: c.tick + 1,
        head: Math.max(c.tick + 1, c.head),
      }))
      this.persist()
      db.exec("COMMIT")
      this.views = next
    } catch (e) {
      db.exec("ROLLBACK")
      this.cursors = prev
      throw e
    }
    return calls
  }
}

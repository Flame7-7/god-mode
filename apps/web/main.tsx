/// <reference types="vite/client" />
import React, { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import type { Live } from "../../packages/shared/src/live.ts"
import { MapView, Portrait } from "./Map.tsx"
import "@fontsource/press-start-2p/latin-400.css"
import "@fontsource/space-grotesk/latin-500.css"
import "@fontsource/space-grotesk/latin-700.css"
import "./style.css"

let socket: Pick<WebSocket, "readyState" | "send">
const send = (command: object) => {
  if (socket.readyState === 1) socket.send(JSON.stringify(command))
}
function time(t: number) {
  const m = (t + 480) % 1440
  return [Math.floor(m / 60), m % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")
}
import type { WorldEvent } from "../../packages/shared/src/model.ts"
function Tree({
  event,
  select,
}: {
  event: WorldEvent
  select: (id: string) => void
}) {
  function branch(parent: string): React.ReactNode {
    return event.nodes
      .filter((n) => n.source === parent)
      .map((n) => (
        <div className="branch" key={n.listener}>
          <button onClick={() => select(n.listener)}>
            {n.listener} · {Math.round(n.confidence * 100)}%
          </button>
          {n.mutated && <div style={{ color: event.color }}>↳ {n.claim}</div>}
          {branch(n.listener)}
        </div>
      ))
  }
  return (
    <details open>
      <summary style={{ color: event.color }}>
        {event.description} ·{" "}
        {event.nodes.filter((n) => n.confidence >= 0.5).length}/20
      </summary>
      <small>
        {event.location} · {event.witnesses.length} witnesses ·{" "}
        {event.effects.join(", ") || "news"}
      </small>
      {branch("self")}
    </details>
  )
}
function App() {
  const [focus, choose] = useState(0),
    [at, scrub] = useState<number | null>(null)
  const [data, set] = useState<Live>(),
    [tab, show] = useState("Chronicle"),
    [id, select] = useState(""),
    [input, type] = useState(""),
    [offline, down] = useState(false)
  useEffect(() => {
    if (import.meta.env.MODE === "demo") {
      let cancelled = false
      let stop: (() => void) | undefined
      import("./demo.ts").then(({ start }) => {
        if (cancelled) return
        const demo = start(set)
        socket = demo
        stop = demo.close
      })
      return () => {
        cancelled = true
        stop?.()
      }
    }
    let retry: number
    let connection: WebSocket
    function connect() {
      connection = new WebSocket("ws://" + location.host)
      socket = connection
      connection.onmessage = (e) => {
        set(JSON.parse(e.data))
        down(false)
      }
      connection.onclose = () => {
        down(true)
        retry = window.setTimeout(connect, 1500)
      }
    }
    connect()
    return () => {
      clearTimeout(retry)
      connection.onclose = null
      connection.close()
    }
  }, [])
  if (!data) return <main>Connecting to Bramblewick…</main>
  const split = data.views.length === 2
  const branch = split ? focus : 0
  const view = data.views[branch],
    { world, feed } = view,
    { tick, villagers } = world
  const v = villagers.find((p) => p.id === id)
  const changed = split
    ? villagers
        .filter(
          (p, i) =>
            JSON.stringify(p) !==
            JSON.stringify(data.views[1 - branch].world.villagers[i]),
        )
        .map((p) => p.id)
    : []
  const avatar = (name: string) => (
    <Portrait i={villagers.findIndex((p) => p.id === name)} />
  )
  return (
    <main>
      <header>
        <h1>
          <svg width="42" height="35" viewBox="0 0 21 17" fill="currentColor">
            <path d="M1 8h2V6h3V4h9v2h3v2h2v4h-2v2h-3v2H6v-2H3v-2H1zM9 0h3v3H9zM2 2h2v2H2zm15 0h2v2h-2z" />
            <path fill="#171820" d="M7 7h7v6H7z" />
            <path fill="white" d="M8 7h3v3H8z" />
          </svg>
          GOD MODE
        </h1>
        <div className="row">
          <span className="sun">☀</span> Day{" "}
          {1 + Math.floor((tick + 480) / 1440)} <b>{time(tick)}</b>
        </div>
        <nav>
          <button
            aria-label={data.speed ? "Pause" : "Play"}
            onClick={() => send({ speed: data.speed ? 0 : 1 })}
          >
            {data.speed ? "Ⅱ" : "▶"}
          </button>
          <button
            aria-label="Single step"
            onClick={() => send({ speed: 0, step: true })}
          >
            ▸▏
          </button>
          {[1, 2, 5].map((n) => (
            <button
              key={n}
              className={data.speed === n ? "active" : ""}
              onClick={() => send({ speed: n })}
            >
              {n}×
            </button>
          ))}
        </nav>
        <button
          title="New village"
          aria-label="Reset"
          onClick={() => {
            if (confirm("Start a new village?")) {
              send({ reset: true })
              scrub(null)
              choose(0)
              select("")
            }
          }}
        >
          ↻
        </button>
      </header>
      {(offline || data.error) && (
        <p role="alert">{offline ? "Reconnecting…" : data.error}</p>
      )}
      <div className="layout">
        <section>
          <div className={split ? "split" : ""}>
            {data.views.map((item, i) => (
              <div key={i} className={split && branch === i ? "focus" : ""}>
                <div className="bar">
                  {split ? (
                    <button onClick={() => choose(i)}>
                      World {i ? "B" : "A"}
                    </button>
                  ) : (
                    <strong>Bramblewick</strong>
                  )}
                  <small>
                    {split
                      ? item.world.poisoned
                        ? "Poisoned well"
                        : "Clean well"
                      : "20 villagers"}
                  </small>
                  {!split && world.events.length > 0 && (
                    <button
                      className="story"
                      style={{ color: world.events.at(-1)?.color }}
                      onClick={() => {
                        show("Rumours")
                        select("")
                      }}
                    >
                      ●{" "}
                      {
                        world.events
                          .at(-1)
                          ?.nodes.filter((n) => n.confidence >= 0.5).length
                      }
                      /20
                    </button>
                  )}
                  <i />
                  {!data.speed
                    ? "Paused"
                    : !i && tick < data.head
                      ? "Replay"
                      : "Live"}
                </div>
                <MapView
                  view={item}
                  selected={id}
                  changed={changed}
                  select={(name) => {
                    select(name)
                    choose(i)
                  }}
                />
                {split && (
                  <div className="bar">
                    <small>
                      {
                        item.world.villagers.filter((v) => v.needs.health < 100)
                          .length
                      }{" "}
                      sick ·{" "}
                      {item.world.events
                        .at(-1)
                        ?.nodes.filter((n) => n.confidence >= 0.5).length ??
                        0}{" "}
                      believe latest
                    </small>
                    <button
                      onClick={() => {
                        send({ keep: i })
                        choose(0)
                        scrub(null)
                      }}
                    >
                      Keep {i ? "B" : "A"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="timeline">
            {split ? (
              <>
                <span>
                  Tick {tick} · {changed.length} villagers differ
                </span>
                <small>Gold markers show changes</small>
              </>
            ) : (
              <>
                <span>
                  {at === null ? "Tick " : "Fork at "}
                  {at ?? tick}
                </span>
                <input
                  type="range"
                  aria-label="Fork tick"
                  min={0}
                  max={data.head}
                  value={at ?? tick}
                  onChange={(e) => {
                    send({ speed: 0 })
                    scrub(Number(e.target.value))
                  }}
                />
                {at !== null && (
                  <button onClick={() => scrub(null)}>Now</button>
                )}
                <button
                  aria-label="Fork timeline"
                  className="fork"
                  onClick={() => {
                    choose(1)
                    send({ fork: at ?? tick })
                    scrub(null)
                  }}
                >
                  ⑂ Fork timeline
                </button>
              </>
            )}
          </div>
          {split && (
            <div className="targets">
              Intervene in{" "}
              {[0, 1].map((i) => (
                <button
                  key={i}
                  disabled={!i && tick < data.head}
                  className={branch === i ? "selected" : ""}
                  onClick={() => choose(i)}
                >
                  World {i ? "B" : "A"}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (input.trim() && !offline) {
                send({ input, target: branch })
                scrub(null)
                type("")
                show("Chronicle")
                select("")
              }
            }}
          >
            <span>ϟ</span>
            <input
              aria-label="World event"
              placeholder="What happens next?"
              maxLength={500}
              value={input}
              onChange={(e) => type(e.target.value)}
            />
            <button disabled={!branch && tick < data.head} className="gold">
              Intervene ↵
            </button>
          </form>
          <div className="ideas">
            {[
              "The well is poisoned",
              "A prophet arrives",
              "A healer arrives with an antidote",
            ].map((s) => (
              <button key={s} onClick={() => type(s)}>
                {s}
              </button>
            ))}
          </div>
        </section>
        <aside>
          <div className="tabs">
            {["Chronicle", "Villagers", "Rumours"].map((t) => (
              <button
                key={t}
                className={!v && tab === t ? "selected" : ""}
                onClick={() => {
                  show(t)
                  select("")
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <article key={tab + id}>
            {v ? (
              <div className="detail">
                <button className="close" onClick={() => select("")}>
                  ×
                </button>
                {avatar(v.id)}
                <h2>{v.name}</h2>
                {v.occupation}
                {split && (
                  <p>
                    World {branch ? "A" : "B"} ·{" "}
                    {
                      data.views[1 - branch].world.villagers.find(
                        (p) => p.id === id,
                      )?.reason
                    }
                  </p>
                )}
                <h3>
                  {v.action} {v.action !== "socialize" && "· " + v.destination}
                </h3>
                {v.reason}
                {Object.entries(v.needs).map(([k, n]) => (
                  <label key={k}>
                    {k}
                    <meter value={n} max="100" />
                    {Math.round(n)}
                  </label>
                ))}
                <h3>Beliefs</h3>
                {!v.beliefs.length && "No claims yet."}
                {v.beliefs.map((b) => (
                  <p key={b.eventId}>
                    {b.claim} · {Math.round(b.confidence * 100)}% via {b.source}
                  </p>
                ))}
                <details>
                  <summary>Personality & relationships</summary>
                  {Object.entries(v.personality).map(([k, x]) => (
                    <label key={k}>
                      {k}
                      <meter value={x} />
                      {Math.round(100 * x)}%
                    </label>
                  ))}
                  {Object.entries(v.relationships)
                    .sort((a, b) => b[1].trust - a[1].trust)
                    .map(([name, bond]) => (
                      <p key={name}>
                        {name} · {Math.round(bond.trust * 100)}% trust ·{" "}
                        {Math.round(bond.familiarity * 100)}% familiar
                      </p>
                    ))}
                </details>
                <h3>Memories</h3>
                {v.memories
                  .slice()
                  .reverse()
                  .map((m, i) => (
                    <p key={i}>
                      {time(m.tick)} · {m.source} · {m.description}
                    </p>
                  ))}
              </div>
            ) : tab === "Rumours" ? (
              <div className="detail">
                {!world.events.length && "Intervene to start a rumour."}
                {world.events
                  .slice()
                  .reverse()
                  .map((e) => (
                    <Tree key={e.id} event={e} select={select} />
                  ))}
              </div>
            ) : tab === "Villagers" ? (
              villagers.map((p) => (
                <button
                  className="item"
                  key={p.id}
                  onClick={() => select(p.id)}
                >
                  {avatar(p.id)}
                  <strong>{p.name}</strong>
                  <small>{p.action}</small>
                </button>
              ))
            ) : (
              feed.map((f, i) => {
                const known = villagers.some((p) => p.id === f.name)
                return (
                  <button
                    className="item"
                    key={i}
                    disabled={!known && !f.event}
                    onClick={() => (f.event ? show("Rumours") : select(f.name))}
                  >
                    {known ? avatar(f.name) : <em>✦</em>}
                    <div>
                      <strong>
                        {f.name}
                        {f.to && " → " + f.to}
                      </strong>
                      <small>{time(f.tick)}</small>
                      <div>{f.text}</div>
                    </div>
                  </button>
                )
              })
            )}
          </article>
        </aside>
      </div>
      <footer>
        <b>{data.provider}</b> Calls {data.calls}/{data.limit} per tick{" "}
        <span>~{data.tokens.toLocaleString()} tokens</span>
        <span>
          {data.hits} cached · {data.fallbacks} rule fallbacks
        </span>
      </footer>
    </main>
  )
}
createRoot(document.getElementById("root")!).render(<App />)

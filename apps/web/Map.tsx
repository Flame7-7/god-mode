import React, { useEffect, useRef } from "react"
import { Application, Sprite, Texture } from "pixi.js"
import type { View } from "../../packages/shared/src/live.ts"
import { terrain, W, H, person, box } from "./art.ts"

export function Portrait({ i }: { i: number }) {
  return (
    <canvas
      width="21"
      height="22"
      className="portrait"
      ref={(el) => {
        if (el) {
          const c = el.getContext("2d")!
          c.clearRect(0, 0, 21, 22)
          person(c, 10, 21, i, 0)
        }
      }}
    />
  )
}
type Props = {
  changed: string[]
  view: View
  select: (s: string) => void
  selected: string
}
export function MapView(props: Props) {
  const ref = useRef<HTMLDivElement>(null),
    latest = useRef(props)
  latest.current = props
  useEffect(() => {
    const el = ref.current!,
      base = terrain(),
      frame = document.createElement("canvas")
    frame.width = W
    frame.height = H
    const c = frame.getContext("2d")!
    const app = new Application()
    let stopped = false,
      raf = 0,
      tex: Texture | undefined
    const locations: { x: number; y: number; id: string }[] = []
    const bubble = document.createElement("span")
    bubble.className = "bubble"
    el.append(frame, bubble)
    async function init() {
      if (!document.createElement("canvas").getContext("webgl2")) return
      await app.init({
        width: W,
        height: H,
        antialias: false,
        autoStart: false,
        preference: "webgl",
      })
      if (stopped) {
        app.destroy()
        return
      }
      tex = Texture.from(frame)
      tex.source.scaleMode = "nearest"
      app.stage.addChild(new Sprite(tex))
      frame.replaceWith(app.canvas)
    }
    init().catch(console.warn)
    function draw(t: number) {
      const {
        view: { world, feed },
        selected,
      } = latest.current
      c.setLineDash([])
      c.drawImage(base, 0, 0)
      for (let y = 3; y < H; y += 19) {
        if (y > 135 && y < 168) continue
        const x =
          420 +
          14 * Math.sin(y / 35) +
          8 * Math.sin(y / 17) +
          Math.sin(t / 900 + y) * 5
        box(c, x, y, 5, 1, "#b8f5e2")
        box(c, x + 5, y + 2, 3, 1, "#93e7dc")
      }
      for (const x of [77, 220, 345])
        for (let j = 0; j < 3; j++) {
          const f = (t / 140 + j * 6 + x) % 18
          box(c, x + 12 + Math.sin(f / 3) * 2, 22 - f, 4, 3, "#fffad475")
        }
      for (const event of world.events.slice(-8)) {
        const age = world.tick - event.tick
        const l = world.locations[event.location],
          x = l.x * 16 + 28,
          y = l.y * 12 + 51
        if (event.effects.includes("arrival") && age < 180) {
          person(c, x + 13, y - 8, 4, 0)
          box(c, x + 5, y - 25, 2, 18, "#6c3d28")
          box(c, x + 4, y - 27, 4, 4, "#ffdd53")
        }
        if (age < 12) {
          c.beginPath()
          c.strokeStyle = event.color
          c.lineWidth = 2
          c.arc(x, y, age * 3, 0, Math.PI * 2)
          c.stroke()
        }
      }
      if (world.poisoned) box(c, 213, 145, 16, 4, "#cf44fe")
      const night = (world.tick + 480) % 1440
      if (night > 1140 || night < 330) box(c, 0, 0, W, H, "#16164b88")
      const occupied = new Set<string>()
      world.villagers.forEach((v, i) => {
        let x = 16 * v.position.x + 28,
          y = 12 * v.position.y + 51
        for (let k = 0; occupied.has(x + "," + y); k++) {
          x = 16 * v.position.x + 28 + ((k % 5) - 2) * 16
          y =
            12 * v.position.y +
            51 +
            (1 + Math.floor(k / 5)) * 19 * (v.position.y > 13 ? -1 : 1)
        }
        occupied.add(x + "," + y)
        y = Math.max(24, Math.min(H - 3, y))
        const p = (locations[i] ??= { x, y, id: v.id })
        const moving = Math.abs(x - p.x) + Math.abs(y - p.y) > 1
        p.x += (x - p.x) * 0.16
        p.y += (y - p.y) * 0.16
        const belief = v.beliefs.findLast((b) => b.confidence >= 0.5)
        const color = world.events.find((e) => e.id === belief?.eventId)?.color
        if (
          belief &&
          color &&
          belief.source !== "self" &&
          world.tick - belief.tick < 5
        ) {
          const source = locations.find((q) => q.id === belief.source)
          if (source) {
            c.strokeStyle = color
            c.lineWidth = 2
            c.setLineDash([3, 2])
            c.lineDashOffset = -Math.floor(t / 80)
            c.beginPath()
            c.moveTo(source.x, source.y - 8)
            c.lineTo(p.x, p.y - 8)
            c.stroke()
          }
        }
        if (latest.current.changed.includes(v.id)) {
          box(c, p.x - 4, p.y - 25, 8, 5, "#342732")
          box(c, p.x - 3, p.y - 24, 6, 3, "#ffda38")
        }
        person(
          c,
          p.x,
          p.y + (!moving && Math.sin(t / 360 + i) > 0 ? 1 : 0),
          i,
          moving ? Math.floor(t / 130) % 2 : 0,
          v.id === selected ? "white" : color,
        )
      })
      const talk = feed.find(
        (f) =>
          world.tick - f.tick <= 7 && locations.some((p) => p.id === f.name),
      )
      const speaker = locations.find((p) => p.id === talk?.name)
      bubble.hidden = !speaker
      if (talk && speaker) {
        bubble.textContent =
          talk.text.length > 64 ? talk.text.slice(0, 61) + "…" : talk.text
        bubble.style.left =
          Math.max(17, Math.min(83, (speaker.x / W) * 100)) + "%"
        bubble.style.bottom =
          Math.min(73, (1 - (speaker.y - 24) / H) * 100) + "%"
      }
      if (tex) {
        tex.source.update()
        app.render()
      }
      raf = requestAnimationFrame(draw)
    }
    function hit(e: MouseEvent) {
      const b = el.getBoundingClientRect()
      const x = ((e.clientX - b.x) * W) / b.width,
        y = ((e.clientY - b.y) * H) / b.height
      return locations.findLast(
        (p) => Math.abs(p.x - x) < 9 && Math.abs(p.y - y - 9) < 12,
      )
    }
    el.onclick = (e) => {
      const p = hit(e)
      if (p) latest.current.select(p.id)
    }
    el.onmousemove = (e) => {
      const p = hit(e)
      el.style.cursor = p ? "pointer" : "default"
      el.title = p?.id || ""
    }
    draw(0)
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      if (tex) {
        app.destroy()
        tex.destroy(true)
      }
      el.replaceChildren()
    }
  }, [])
  return <div className="map" ref={ref} />
}

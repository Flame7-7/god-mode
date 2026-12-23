import type { World } from "./model.ts"
export type Entry = {
  tick: number
  name: string
  to?: string
  text: string
  event?: string
}
export type View = { world: World; feed: Entry[] }
export type Live = {
  head: number
  views: View[]
  speed: number
  calls: number
  tokens: number
  hits: number
  fallbacks: number
  limit: number
  provider: string
  error?: string
}

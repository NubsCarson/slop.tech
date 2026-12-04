import { useSyncExternalStore } from "react"
import { type AliasFacts, canonical, match, type Route } from "./routes.ts"

export interface Kept {
  readonly prompt?: string
}

export interface Here {
  readonly href: string
  readonly hash: string
  readonly route: Route | undefined
  readonly kept: Kept
}

const listeners = new Set<() => void>()
let here: Here | undefined

const keptOf = (state: unknown): Kept =>
  typeof state === "object" && state !== null && "prompt" in state && typeof state.prompt === "string" ? { prompt: state.prompt } : {}

function read(): Here {
  const to = canonical(window.location)
  if (to !== undefined) window.history.replaceState(window.history.state, "", to)
  const { pathname, search, hash } = window.location
  return { href: `${pathname}${search}${hash}`, hash, route: match(pathname, search), kept: keptOf(window.history.state) }
}

function changed() {
  here = read()
  for (const listener of [...listeners]) listener()
}

export function settle(facts: AliasFacts) {
  const to = canonical(window.location, facts)
  if (to !== undefined) navigate(to, { replace: true, kept: keptOf(window.history.state) })
}

export function navigate(to: string, options: { readonly replace?: boolean; readonly kept?: Kept } = {}) {
  const state = options.kept ?? {}
  if (options.replace) window.history.replaceState(state, "", to)
  else window.history.pushState(state, "", to)
  changed()
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("popstate", changed)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("popstate", changed)
  }
}

const snapshot = () => (here ??= read())

export const useHere = (): Here => useSyncExternalStore(subscribe, snapshot)

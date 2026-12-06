// spec/approvals/index.md, "Story: Answer from anywhere"; spec/approvals/index.md, "Story: Step up for anything risky"
import { Effect, Exit } from "effect"
import type { Driver, Options } from "../../gen/approvals.conformance.ts"
import type { Actor, Ask, Event } from "../../gen/approvals.ts"
import { askMachine } from "../../src/index.ts"
import { asAgent, asPerson, asVibeCloud } from "../../src/sender.auth.vibe"

let states = new Map<string, Ask>()

function senderOf(by: unknown) {
  if (by === "Agent") return asAgent()
  if (by === "VibeCloud") return asVibeCloud()
  return asPerson()
}

function isActor(by: unknown): by is Actor {
  return by === "Person" || by === "Agent" || by === "VibeCloud"
}

export const driver: Driver = {
  reset() {
    states = new Map<string, Ask>()
  },
  async dispatch(key: string, event: Event, by?: unknown) {
    if (!isActor(by)) return "refused"
    const current = states.get(key) ?? askMachine.initial
    const result = await Effect.runPromiseExit(askMachine.apply(current, event, senderOf(by)))
    if (Exit.isFailure(result)) return "refused"
    states.set(key, result.value)
    return "accepted"
  },
  async receive(key: string, raw: unknown, by?: unknown) {
    if (!isActor(by)) return "refused"
    const decoded = await Effect.runPromiseExit(askMachine.decodeEvent(raw))
    if (Exit.isFailure(decoded)) return "refused"
    return driver.dispatch(key, decoded.value, by)
  },
  observe(key: string): Ask {
    return states.get(key) ?? askMachine.initial
  },
}

export const options: Options = { keys: ["ask-1"] }

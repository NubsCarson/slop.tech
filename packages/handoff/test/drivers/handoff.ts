// spec/handoff/index.md, "Story: Connect the agent I already use"
import { Effect, Exit } from "effect"
import type { Driver, Options } from "../../gen/handoff.conformance.ts"
import type { Actor, Event, Work } from "../../gen/handoff.ts"
import { workMachine } from "../../src/index.ts"
import { asCloudHarness, asLocalHarness, asPerson, asVibeCloud } from "../../src/sender.auth.vibe"

let states = new Map<string, Work>()

function isActor(by: unknown): by is Actor {
  return by === "Person" || by === "LocalHarness" || by === "CloudHarness" || by === "VibeCloud"
}

function senderOf(by: Actor) {
  if (by === "LocalHarness") return asLocalHarness()
  if (by === "CloudHarness") return asCloudHarness()
  if (by === "VibeCloud") return asVibeCloud()
  return asPerson()
}

export const driver: Driver = {
  reset() {
    states = new Map<string, Work>()
  },
  async dispatch(key: string, event: Event, by?: unknown) {
    if (!isActor(by)) return "refused"
    const current = states.get(key) ?? workMachine.initial
    const result = await Effect.runPromiseExit(workMachine.apply(current, event, senderOf(by)))
    if (Exit.isFailure(result)) return "refused"
    states.set(key, result.value)
    return "accepted"
  },
  async receive(key: string, raw: unknown, by?: unknown) {
    if (!isActor(by)) return "refused"
    const decoded = await Effect.runPromiseExit(workMachine.decodeEvent(raw))
    if (Exit.isFailure(decoded)) return "refused"
    return driver.dispatch(key, decoded.value, by)
  },
  observe(key: string): Work {
    return states.get(key) ?? workMachine.initial
  },
}

export const options: Options = { keys: ["thread-1"] }

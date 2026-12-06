// spec/agents/index.md, "Story: Bring my own subscriptions"
import { Effect, Exit } from "effect"
import type { Driver, Options } from "../../gen/agents.conformance.ts"
import type { Actor, Event, Work } from "../../gen/agents.ts"
import { agentsMachine } from "../../src/index.ts"
import { asMe, asTeammate, asVibeCloud } from "../../src/sender.auth.vibe"

let states = new Map<string, Work>()

function isActor(by: unknown): by is Actor {
  return by === "Me" || by === "Teammate" || by === "VibeCloud"
}

function senderOf(by: Actor) {
  if (by === "Teammate") return asTeammate()
  if (by === "VibeCloud") return asVibeCloud()
  return asMe()
}

export const driver: Driver = {
  reset() {
    states = new Map<string, Work>()
  },
  async dispatch(key: string, event: Event, by?: unknown) {
    if (!isActor(by)) return "refused"
    const current = states.get(key) ?? agentsMachine.initial
    const result = await Effect.runPromiseExit(agentsMachine.apply(current, event, senderOf(by)))
    if (Exit.isFailure(result)) return "refused"
    states.set(key, result.value)
    return "accepted"
  },
  async receive(key: string, raw: unknown, by?: unknown) {
    if (!isActor(by)) return "refused"
    const decoded = await Effect.runPromiseExit(agentsMachine.decodeEvent(raw))
    if (Exit.isFailure(decoded)) return "refused"
    return driver.dispatch(key, decoded.value, by)
  },
  observe(key: string): Work {
    return states.get(key) ?? agentsMachine.initial
  },
}

export const options: Options = { keys: ["agent-1"] }

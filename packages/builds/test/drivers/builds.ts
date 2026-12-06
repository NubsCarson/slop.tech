// spec/builds/index.md, "Story: Build for every screen"; spec/builds/index.md, "Story: Reach the store"; spec/builds/index.md, "Story: Try it on a device I don't own"; spec/builds/index.md, "Story: Manage store testers"
import { Effect } from "effect"
import { openDatabase, scratchDir, type Database } from "@vc/harness"
import type { Driver, Options } from "../../gen/builds.conformance.ts"
import type { Actor, Event, StoreTarget } from "../../gen/builds.ts"
import { builds, buildsMachine } from "../../src/index.ts"

interface HarnessState {
  readonly db: Database
}

const targetHost = builds.hosts[0]
let current: HarnessState | undefined

function stateDb(): Database {
  if (current === undefined) throw new Error("builds conformance driver was not reset")
  return current.db
}

function actorOf(by: unknown): Actor {
  if (by === "Person" || by === "Agent" || by === "Staff") return by
  return "Person"
}

function loadState(db: Database, key: string): Effect.Effect<StoreTarget, unknown> {
  return Effect.gen(function* () {
    const [row] = db.rows<{ readonly state: string }>(
      "select state from machine where area = ? and key = ?",
      "builds",
      key,
    )
    if (row === undefined) return buildsMachine.initial
    return yield* buildsMachine.decodeState(JSON.parse(row.state))
  })
}

function saveState(db: Database, key: string, state: StoreTarget): void {
  db.run(
    "insert into machine (area, key, state, seq) values (?, ?, ?, 1) on conflict (area, key) do update set state = excluded.state, seq = machine.seq + 1",
    "builds",
    key,
    JSON.stringify(state),
  )
}

export const driver: Driver = {
  reset() {
    current?.db.close()
    const dir = scratchDir()
    const db = openDatabase(`${dir}/builds.db`)
    db.run(
      "create table if not exists machine (area text not null, key text not null, state text not null, seq integer not null, primary key (area, key))",
    )
    current = { db }
  },
  async dispatch(key, event: Event, by?: unknown) {
    const db = stateDb()
    const program = Effect.gen(function* () {
      const before = yield* loadState(db, key)
      const after = (yield* targetHost.apply(before, event, actorOf(by))) as StoreTarget
      saveState(db, key, after)
      return "accepted" as const
    }).pipe(Effect.catch(() => Effect.succeed("refused" as const)))
    return Effect.runPromise(program)
  },
  async receive(key, raw, by?: unknown) {
    const db = stateDb()
    const program = Effect.gen(function* () {
      const decoded = (yield* targetHost.decodeEvent(raw)) as Event
      const before = yield* loadState(db, key)
      const after = (yield* targetHost.apply(before, decoded, actorOf(by))) as StoreTarget
      saveState(db, key, after)
      return "accepted" as const
    }).pipe(Effect.catch(() => Effect.succeed("refused" as const)))
    return Effect.runPromise(program)
  },
  async observe(key) {
    const db = stateDb()
    return Effect.runPromise(loadState(db, key))
  },
}

export const options: Options = {
  keys: ["ios", "windows"],
}

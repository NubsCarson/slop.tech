// spec/delivery/index.md, "Story: A message between cells is applied once"; spec/delivery/index.md, "Story: Nothing is lost and nothing is taken twice"
import { Deferred, Effect, Fiber } from "effect"
import type { Driver, Options } from "../../gen/delivery.conformance.ts"
import type { Delivery } from "../../gen/delivery.ts"
import type { CourierShape, Reply, Signal } from "../../src/index.ts"
import { callTool, fileOf, makeWorld, refs, serve } from "../toy.vibe"
import type { Served, World } from "../toy.vibe"
import { openSqlite, parseJson, scratchDir } from "../sqlite.ts"
import type { OpenedSqlite } from "../sqlite.ts"

const day = 24 * 60 * 60 * 1000

interface Sent {
  readonly signal: Signal
  readonly reply: Deferred.Deferred<Reply>
}

interface Waiting extends Sent {
  readonly fiber: Fiber.Fiber<void>
}

interface Run {
  readonly world: World
  sender: Served | undefined
  receiver: Served | undefined
  net: Signal[]
  acks: number[]
  readonly waiting: Map<number, Waiting>
  readonly fibers: Set<Fiber.Fiber<void>>
  target: { readonly id: number; readonly sent: Deferred.Deferred<Sent> } | undefined
  acking: number | undefined
  crashed: boolean
  repeats: number
  crashedWithPending: boolean
}

const idOf = (signal: Signal) => Number(signal.id.slice(signal.id.lastIndexOf(":") + 1))

let current: Run | undefined

function now(): Run {
  if (current === undefined) throw new Error("the driver was not reset")
  return current
}

function courierFor(run: Run): CourierShape {
  return {
    deliver: (signal) => Effect.gen(function* () {
      const id = idOf(signal)
      if (run.acking === id) return { kind: "ack" } satisfies Reply
      const target = run.target
      if (target?.id !== id) return yield* Effect.fail({ kind: "Unreachable" as const })
      const reply = yield* Deferred.make<Reply>()
      run.net.push(signal)
      yield* Deferred.succeed(target.sent, { signal, reply })
      return yield* Deferred.await(reply)
    }),
  }
}

async function open(run: Run) {
  const at = refs(run.world)
  run.receiver = await Effect.runPromise(serve(run.world, at.org))
  run.sender = await Effect.runPromise(serve(run.world, at.project, courierFor(run)))
}

function reading<A>(run: Run, use: (sender: OpenedSqlite, receiver: OpenedSqlite) => A): A {
  if (run.sender !== undefined && run.receiver !== undefined) return use(run.sender.db, run.receiver.db)
  const at = refs(run.world)
  const files = [openSqlite(fileOf(run.world, at.project)), openSqlite(fileOf(run.world, at.org))] as const
  try {
    return use(files[0], files[1])
  } finally {
    files[0].close()
    files[1].close()
  }
}

const outboxOf = (sender: OpenedSqlite) => sender.rows<{ readonly id: string }>("select id from outbox where kind = 'signal'").map((row) => Number(row.id.slice(row.id.lastIndexOf(":") + 1)))

async function stop(run: Run) {
  await Effect.runPromise(Effect.forEach([...run.fibers], (fiber) => Fiber.interrupt(fiber), { discard: true }))
  run.fibers.clear()
  run.waiting.clear()
  run.sender?.db.close()
  run.receiver?.db.close()
  run.sender = undefined
  run.receiver = undefined
}

async function pumpRow(run: Run, id: number) {
  const sender = run.sender
  if (run.crashed || sender === undefined || !outboxOf(sender.db).includes(id)) return "refused" as const
  const waiting = run.waiting.get(id)
  if (waiting !== undefined) {
    run.net.push(waiting.signal)
    return "accepted" as const
  }
  run.world.time.now += day
  const sent = await Effect.runPromise(Deferred.make<Sent>())
  run.target = { id, sent }
  const fiber = Effect.runFork(sender.runtime.pump)
  run.fibers.add(fiber)
  const notSent = Fiber.join(fiber).pipe(Effect.flatMap(() => Effect.die(new Error(`the pump did not send row ${id}`))))
  const { signal, reply } = await Effect.runPromise(Effect.raceFirst(Deferred.await(sent), notSent))
  run.target = undefined
  run.waiting.set(id, { signal, reply, fiber })
  return "accepted" as const
}

async function deliver(run: Run, j: number) {
  const receiver = run.receiver
  if (run.crashed || receiver === undefined || j < 0 || j >= run.net.length) return "refused" as const
  const [signal] = run.net.splice(j, 1)
  const before = appliedOf(receiver.db)
  const reply = await Effect.runPromise(receiver.runtime.command({ kind: "signal", signal: signal! }))
  if (reply.kind !== "ack") throw new Error(`the receiver answered ${reply.kind}`)
  if (appliedOf(receiver.db) === before) run.repeats += 1
  run.acks.push(idOf(signal!))
  return "accepted" as const
}

async function takeAck(run: Run, j: number) {
  const sender = run.sender
  if (run.crashed || sender === undefined || j < 0 || j >= run.acks.length) return "refused" as const
  const [id] = run.acks.splice(j, 1)
  const waiting = run.waiting.get(id!)
  if (waiting !== undefined) {
    run.waiting.delete(id!)
    await Effect.runPromise(Deferred.succeed(waiting.reply, { kind: "ack" }))
    await Effect.runPromise(Fiber.join(waiting.fiber))
    run.fibers.delete(waiting.fiber)
    return "accepted" as const
  }
  if (!outboxOf(sender.db).includes(id!)) return "accepted" as const
  run.world.time.now += day
  run.acking = id
  await Effect.runPromise(sender.runtime.pump)
  run.acking = undefined
  return "accepted" as const
}

function appliedOf(receiver: OpenedSqlite) {
  const [row] = receiver.rows<{ readonly state: string }>("select state from machine where area = 'toy__tally' and key = 'tally'")
  return row === undefined ? 0 : (parseJson(row.state) as { readonly total: number }).total
}

export const driver: Driver = {
  async reset() {
    if (current !== undefined) await stop(current)
    current = {
      world: makeWorld(scratchDir()),
      sender: undefined,
      receiver: undefined,
      net: [],
      acks: [],
      waiting: new Map(),
      fibers: new Set(),
      target: undefined,
      acking: undefined,
      crashed: false,
      repeats: 0,
      crashedWithPending: false,
    }
    await open(current)
  },
  async dispatch(_key, event) {
    const run = now()
    switch (event.type) {
      case "commitStep": {
        if (run.crashed || run.sender === undefined) return "refused"
        const reply = await Effect.runPromise(callTool(run.sender, "add", { key: run.world.project, note: "step" }))
        return reply.kind === "done" ? "accepted" : "refused"
      }
      case "pumpRow": return pumpRow(run, event.id)
      case "deliver": return deliver(run, event.j)
      case "takeAck": return takeAck(run, event.j)
      case "repeat": {
        if (event.j < 0 || event.j >= run.net.length) return "refused"
        run.net.push(run.net[event.j]!)
        return "accepted"
      }
      case "crash": {
        if (run.crashed) return "refused"
        run.crashedWithPending ||= reading(run, (sender) => outboxOf(sender).length > 0)
        await stop(run)
        run.acks = []
        run.crashed = true
        return "accepted"
      }
      case "restart": {
        if (!run.crashed) return "refused"
        await open(run)
        run.crashed = false
        return "accepted"
      }
    }
  },
  observe(): Delivery {
    const run = now()
    return reading(run, (sender, receiver) => {
      const [counter] = sender.rows<{ readonly body: string }>("select body from row where area = '~kit' and kind = 'counter' and id = 'outbox'")
      const emitted = counter === undefined ? 0 : Number(counter.body)
      return {
        emitted,
        made: Array.from({ length: emitted }, (_, i) => i + 1),
        outbox: outboxOf(sender),
        net: run.net.map(idOf),
        inbox: receiver.rows<{ readonly id: string }>("select id from inbox").map((row) => Number(row.id.slice(row.id.lastIndexOf(":") + 1))),
        applied: appliedOf(receiver),
        acks: [...run.acks],
        crashed: run.crashed,
        repeats: run.repeats,
        crashedWithPending: run.crashedWithPending,
      }
    })
  },
}

export const options: Options = { keys: ["delivery"] }

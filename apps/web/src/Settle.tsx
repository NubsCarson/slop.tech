import { Effect, type ManagedRuntime, Stream } from "effect"
import { useLive } from "./live.ts"
import { settle } from "./location.ts"
import type { AliasFacts } from "./routes.ts"

interface SettleProps<R> {
  readonly runtime: ManagedRuntime.ManagedRuntime<R, never>
  readonly id: string
  readonly facts: () => Stream.Stream<AliasFacts, never, R>
}

export function Settle<R>({ runtime, id, facts }: SettleProps<R>) {
  useLive(runtime, `settle/${id}`, () => Stream.tap(Stream.take(facts(), 1), (known) => Effect.sync(() => settle(known))))
  return null
}

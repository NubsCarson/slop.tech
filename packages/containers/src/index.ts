import { Layer, Stream } from "effect";
import { defineArea } from "@vc/kit";

export const containers = defineArea({
  name: "containers",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

export const box = {
  heartbeat: Stream.die(new Error("not implemented")),
  exec: (_cmd: ReadonlyArray<string>) => Stream.die(new Error("not implemented")),
} satisfies {
  readonly heartbeat: Stream.Stream<void>
  readonly exec: (cmd: ReadonlyArray<string>) => Stream.Stream<Uint8Array>
}

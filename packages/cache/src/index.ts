import { Effect, Layer } from "effect";
import { defineArea } from "@vc/kit";

export const cache = defineArea({
  name: "cache",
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
  restore: Effect.die(new Error("not implemented")),
  save: Effect.die(new Error("not implemented")),
} satisfies { readonly restore: Effect.Effect<void>; readonly save: Effect.Effect<void> }

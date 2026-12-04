import { Effect, Layer } from "effect";
import { defineArea } from "@vc/kit";

export const checks = defineArea({
  name: "checks",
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
  run: (_version: number) => Effect.die(new Error("not implemented")),
} satisfies { readonly run: (version: number) => Effect.Effect<"passed" | "failed"> }

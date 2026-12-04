import { Effect, Layer } from "effect";
import { defineArea } from "@vc/kit";

export const hosting = defineArea({
  name: "hosting",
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
  buildPreview: (_version: number) => Effect.die(new Error("not implemented")),
} satisfies { readonly buildPreview: (version: number) => Effect.Effect<{ readonly bundle: string }> }

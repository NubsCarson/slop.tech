import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const review = defineArea({
  name: "review",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

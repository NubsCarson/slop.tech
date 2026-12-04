import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const identity = defineArea({
  name: "identity",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

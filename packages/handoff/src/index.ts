import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const handoff = defineArea({
  name: "handoff",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

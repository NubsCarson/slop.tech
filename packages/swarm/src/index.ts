import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const swarm = defineArea({
  name: "swarm",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const agents = defineArea({
  name: "agents",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

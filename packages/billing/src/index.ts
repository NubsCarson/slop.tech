import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const billing = defineArea({
  name: "billing",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

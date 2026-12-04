import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const prd = defineArea({
  name: "prd",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

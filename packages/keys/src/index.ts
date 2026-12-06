import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const keys = defineArea({
  name: "keys",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

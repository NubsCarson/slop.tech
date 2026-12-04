import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const builds = defineArea({
  name: "builds",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

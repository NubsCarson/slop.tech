import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const projects = defineArea({
  name: "projects",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

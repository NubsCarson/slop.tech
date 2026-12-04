import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const chat = defineArea({
  name: "chat",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

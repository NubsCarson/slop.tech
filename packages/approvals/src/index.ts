import { Layer } from "effect";
import { defineArea } from "@vc/kit";

export const approvals = defineArea({
  name: "approvals",
  hosts: [],
  tools: [],
  emits: [],
  accepts: [],
  listens: [],
  webhooks: [],
  secrets: [],
  providers: () => Layer.empty,
});

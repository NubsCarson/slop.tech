import { defineCommand } from "../runner.ts";

export const staffCommand = defineCommand({
  name: "staff",
  summary: "Staff levers: keys and organizations",
  usage: "pnpm cli staff [--json]",
  run: () => ({ ok: false, message: "pnpm cli staff is not built yet.", exitCode: 1 }),
});

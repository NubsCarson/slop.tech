import { defineCommand } from "../runner.ts";

export const twinCommand = defineCommand({
  name: "twin",
  summary: "Start the digital twins, or verify one against the real service",
  usage: "pnpm cli twin up|verify <name> [--json]",
  run: () => ({ ok: false, message: "pnpm cli twin is not built yet.", exitCode: 1 }),
});

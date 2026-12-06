import { defineCommand } from "../runner.ts";

export const seedCommand = defineCommand({
  name: "seed",
  summary: "Seed a demo organization",
  usage: "pnpm cli seed [--json]",
  run: () => ({ ok: false, message: "pnpm cli seed is not built yet.", exitCode: 1 }),
});

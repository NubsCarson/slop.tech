import { defineCommand } from "../runner.ts";

export const cellsCommand = defineCommand({
  name: "cells",
  summary: "Inspect the cells of a stage",
  usage: "pnpm cli cells [--json]",
  run: () => ({ ok: false, message: "pnpm cli cells is not built yet.", exitCode: 1 }),
});

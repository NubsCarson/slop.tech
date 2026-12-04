import vibelang from "vibelang-vite";
import { defineConfig } from "vitest/config";
import { standInPlugin } from "../test/stand-in.ts";

export default defineConfig({
  plugins: [standInPlugin, vibelang()],
  test: {
    include: ["deploy/**/*.test.ts"],
    pool: "threads",
    isolate: false,
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});

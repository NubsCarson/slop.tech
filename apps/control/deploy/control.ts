import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import type { HashedAssetDirectory } from "vibestack/alchemy";
import { areas } from "../src/areas.vibe";
import { controlWorker } from "../src/durable.vibe";
import { nobody } from "../src/edge.auth.vibe";
import { prebuild } from "./build.ts";

export const control = (assets?: HashedAssetDirectory) =>
  Effect.flatMap(Effect.promise(() => prebuild("worker.ts")), (main) =>
    Cloudflare.Worker(
      "Control",
      {
        main,
        workersDev: true,
        ...(assets
          ? {
              assets: {
                directory: assets.directory,
                hash: assets.hash,
                notFoundHandling: "single-page-application",
                runWorkerFirst: ["/api/*", "/mcp", "/auth/*", "/hooks/*", "/.well-known/*"],
              },
            }
          : {}),
      },
      controlWorker(areas, nobody),
    ),
  );

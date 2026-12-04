import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import type { HashedAssetDirectory } from "vibestack/alchemy";
import { areas } from "../src/areas.vibe";
import { cellClasses } from "../src/cells.vibe";
import { controlWorker } from "../src/durable.vibe";
import { nobody } from "../src/edge.auth.vibe";
import { prebuild } from "./build.ts";

export const cellClassNames = Object.values(cellClasses);

export const control = (assets?: HashedAssetDirectory, options: { readonly standIn: boolean } = { standIn: false }) =>
  Effect.flatMap(Effect.promise(() => prebuild("worker.ts", options)), (main) =>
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

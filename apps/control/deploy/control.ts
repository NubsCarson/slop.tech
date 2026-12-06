import * as Cloudflare from "@alchemy.run/cloudflare";
import type * as D1 from "@alchemy.run/cloudflare/D1";
import * as Effect from "effect/Effect";
import type { HashedAssetDirectory } from "vibestack/alchemy";
import { areas } from "../src/areas.vibe";
import { productionControlWorker } from "../src/production.vibe";
import { controlCrons } from "../src/scheduled.vibe";
import { prebuild } from "./build.ts";

export interface ControlDeployOptions extends Pick<Cloudflare.Workers.WorkerProps, "domain" | "routes"> {
  readonly db?: D1.Database;
  readonly env?: Record<string, unknown>;
  readonly crons?: ReadonlyArray<string>;
  readonly port?: number;
}

export const control = (assets?: HashedAssetDirectory, options?: ControlDeployOptions) =>
  Effect.flatMap(Effect.promise(() => prebuild("worker.ts")), (main) => {
    const env: Record<string, unknown> = { ...(options?.env ?? {}) };
    if (options?.db !== undefined) env.DB = options.db;
    const hasEnv = Object.keys(env).length > 0;
    return Cloudflare.Worker(
      "Control",
      {
        main,
        workersDev: true,
        ...(options?.domain !== undefined ? { domain: options.domain } : {}),
        ...(options?.routes ? { routes: options.routes } : {}),
        crons: [...(options?.crons ?? controlCrons)],
        ...(options?.port !== undefined ? { dev: { port: options.port } } : {}),
        ...(hasEnv ? { env: env as never } : {}),
        ...(assets
          ? {
              assets: {
                directory: assets.directory,
                hash: assets.hash,
                notFoundHandling: "single-page-application",
                runWorkerFirst: ["/api/*", "/mcp", "/auth/*", "/hooks/*", "/.well-known/*", "/git/*"],
              },
            }
          : {}),
      },
      productionControlWorker(areas),
    );
  });

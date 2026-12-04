import path from "node:path";
import * as Workers from "@alchemy.run/cloudflare/Workers";
import type { HashedAssetDirectory } from "vibestack/alchemy";
import type * as Cells from "./worker.ts";

export const cellClasses = ["OrgCell", "ProjectCell", "ThreadCell", "ContainerCell", "PersonCell", "CacheCell", "PlatformCell"] as const;

export const control = (assets?: HashedAssetDirectory) =>
  Workers.Worker("Control", {
    main: path.resolve(import.meta.dirname, "worker.ts"),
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
    env: {
      OrgCell: Workers.DurableObject<Cells.OrgCell>("OrgCell", { className: "OrgCell" }),
      ProjectCell: Workers.DurableObject<Cells.ProjectCell>("ProjectCell", { className: "ProjectCell" }),
      ThreadCell: Workers.DurableObject<Cells.ThreadCell>("ThreadCell", { className: "ThreadCell" }),
      ContainerCell: Workers.DurableObject<Cells.ContainerCell>("ContainerCell", { className: "ContainerCell" }),
      PersonCell: Workers.DurableObject<Cells.PersonCell>("PersonCell", { className: "PersonCell" }),
      CacheCell: Workers.DurableObject<Cells.CacheCell>("CacheCell", { className: "CacheCell" }),
      PlatformCell: Workers.DurableObject<Cells.PlatformCell>("PlatformCell", { className: "PlatformCell" }),
    },
  });

export type ControlEnv = Workers.InferEnv<ReturnType<typeof control>>;

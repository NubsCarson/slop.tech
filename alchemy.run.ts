import path from "node:path";
import type { Providers } from "@alchemy.run/cloudflare/Providers";
import * as Alchemy from "alchemy";
import type { State } from "alchemy/State/State";
import * as Effect from "effect/Effect";
import {
  assertStageGuard,
  hashAssetDirectory,
  resolveAlchemyStateLayer,
  resolveStage,
  verifyDeploymentEndpoints,
  workerOnlyProviders,
} from "vibestack/alchemy";
import { control } from "./apps/control/deploy/control.ts";

const webDist = path.resolve(import.meta.dirname, "apps/web/dist");

const VerifyControl = Alchemy.Action(
  "VerifyControl",
  (input: { readonly url: string; readonly assetHash: string }) =>
    Effect.tryPromise(() =>
      verifyDeploymentEndpoints(
        input.url,
        [
          { path: "/api/v1/health", expectedStatus: 200 },
          { path: "/", expectedStatus: 200, bodyIncludes: ['id="root"'] },
        ],
        { assetHash: input.assetHash },
      ),
    ),
);

const providers = await workerOnlyProviders<Providers>({ from: import.meta.url, includeCommands: true });

const state = await resolveAlchemyStateLayer<State>({ from: import.meta.url, defaultPrefix: "alchemy/vibecloud/" });

export default Alchemy.Stack(
  "VibeCloud",
  { providers, state },
  Effect.gen(function* () {
    const ctx = yield* Alchemy.AlchemyContext;
    const stageTarget = resolveStage({ stage: yield* Alchemy.Stage, cwd: import.meta.dirname });
    assertStageGuard(stageTarget, {});
    const assets = hashAssetDirectory(webDist);
    const worker = yield* control(assets).pipe(Alchemy.AdoptPolicy.adopt(true));
    const url = worker.url.as<string>();
    if (ctx.dev) return { url, stage: stageTarget.stage };
    const receipt = yield* VerifyControl({ url, assetHash: assets.hash });
    return { url, stage: stageTarget.stage, assetHash: assets.hash, receipt };
  }),
);

import path from "node:path";
import type { Providers } from "@alchemy.run/cloudflare/Providers";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { resolveStage, workerOnlyProviders } from "vibestack/alchemy";
import { cellClasses, control } from "./control.ts";

const stage = resolveStage({ mode: "test", cwd: path.resolve(import.meta.dirname, "..") }).stage;
const providers = await workerOnlyProviders<Providers>({ from: import.meta.url });

const ControlStack = Alchemy.Stack(
  "ControlWorkerdTest",
  { providers, state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* control();
    return { url: worker.url };
  }),
);

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({ providers, dev: true, sidecar: false, stage });

const stack = beforeAll(deploy(ControlStack));
afterAll(destroy(ControlStack));

test("an empty control Worker boots its seven cells in local workerd and answers its health check", Effect.gen(function* () {
  const outputs = yield* stack;
  const url = outputs?.url;
  if (!url) throw new Error("Missing local workerd URL");
  expect(url).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):/);
  const health = yield* Effect.promise(() => fetch(`${url}/api/v1/health`));
  expect({ status: health.status, body: yield* Effect.promise(() => health.json()) }).toEqual({
    status: 200,
    body: { ok: true, cells: [...cellClasses].sort() },
  });
  const unknown = yield* Effect.promise(() => fetch(`${url}/api/v1/nothing`));
  expect(unknown.status).toBe(404);
}));

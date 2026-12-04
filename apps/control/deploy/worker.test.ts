import path from "node:path";
import * as Cloudflare from "@alchemy.run/cloudflare";
import type { Providers } from "@alchemy.run/cloudflare/Providers";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { resolveStage, workerOnlyProviders } from "vibestack/alchemy";
import { controlWorker } from "../src/durable.vibe";
import { stubAreas, stubCredentials, org, owner, project } from "../test/stub.vibe";
import { prebuild } from "./build.ts";
import { cellClassNames, control } from "./control.ts";

const stage = resolveStage({ mode: "test", cwd: path.resolve(import.meta.dirname, "..") }).stage;
const providers = await workerOnlyProviders<Providers>({ from: import.meta.url });

const stub = Effect.flatMap(Effect.promise(() => prebuild("stub.ts", { standIn: true })), (main) =>
  Cloudflare.Worker("ControlStub", { main }, controlWorker(stubAreas, stubCredentials)),
);

const ControlStack = Alchemy.Stack(
  "ControlWorkerdTest",
  { providers, state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* control(undefined, { standIn: true });
    const stubbed = yield* stub;
    return { url: worker.url, stub: stubbed.url };
  }),
);

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({ providers, dev: true, sidecar: false, stage });

const stack = beforeAll(deploy(ControlStack));
afterAll(destroy(ControlStack));

const urls = Effect.gen(function* () {
  const outputs = yield* stack;
  if (!outputs?.url || !outputs.stub) throw new Error("Missing local workerd URL");
  return { control: outputs.url, stub: outputs.stub };
});

const as = (person: string) => ({ authorization: `Bearer person:${person}`, "content-type": "application/json" });

const note = (text: string) => JSON.stringify({ org, project, text });

test("the control Worker boots its seven cells in local workerd, answers its health check and asks for credentials (spec/system/index.md, \"Story: Work runs only while the organization may pay for it\")", Effect.gen(function* () {
  const { control: url } = yield* urls;
  expect(url).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):/);
  const health = yield* Effect.promise(() => fetch(`${url}/api/v1/health`));
  expect({ status: health.status, body: yield* Effect.promise(() => health.json()) }).toEqual({
    status: 200,
    body: { ok: true, cells: [...cellClassNames].sort() },
  });
  const unknown = yield* Effect.promise(() => fetch(`${url}/api/v1/nothing`));
  expect(unknown.status).toBe(404);
  const anonymous = yield* Effect.promise(() => fetch(`${url}/mcp`, { method: "POST", body: "{}" }));
  expect([anonymous.status, anonymous.headers.get("www-authenticate")?.includes("oauth-protected-resource")]).toEqual([401, true]);
}));

test("stub areas run in Durable Object cells: SQLite state, a hibernatable WebSocket, an SSE watch and an alarm (spec/system/index.md, \"Story: Work runs only while the organization may pay for it\")", Effect.gen(function* () {
  const { stub: url } = yield* urls;
  const added = yield* Effect.promise(() => fetch(`${url}/api/v1/tools/notes.add`, { method: "POST", headers: { ...as(owner), "idempotency-key": "k1" }, body: note("first") }).then((r) => r.json()));
  expect(added).toEqual({ kind: "done", value: { notes: ["first"] }, seq: 1 });

  const watched = new URL(`${url}/api/v1/watch`);
  watched.searchParams.set("cell", `project:${org}/${project}`);
  watched.searchParams.set("area", "notes");
  watched.searchParams.set("key", "notes");
  const controller = new AbortController();
  const sse = yield* Effect.promise(() => fetch(watched, { headers: as(owner), signal: controller.signal }));
  expect([sse.status, sse.headers.get("content-type")]).toEqual([200, "text/event-stream"]);
  const reader = sse.body!.pipeThrough(new TextDecoderStream()).getReader();
  const frame = () => Effect.promise(async () => {
    let text = "";
    while (!text.includes("\n\n")) text += (await reader.read()).value ?? "";
    return JSON.parse(text.split("data: ")[1]!.split("\n")[0]!) as { readonly seq: number; readonly state: unknown };
  });
  expect(yield* frame()).toEqual({ seq: 1, state: { notes: ["first"] } });
  yield* Effect.promise(() => fetch(`${url}/api/v1/tools/notes.add`, { method: "POST", headers: as(owner), body: note("second") }));
  expect(yield* frame()).toEqual({ seq: 2, state: { notes: ["first", "second"] } });
  yield* Effect.promise(() => fetch(`${url}/api/v1/tools/notes.add`, { method: "POST", headers: as(owner), body: note("later") }));
  expect(yield* frame()).toEqual({ seq: 3, state: { notes: ["first", "second", "later"] } });
  expect(yield* frame()).toEqual({ seq: 4, state: { notes: ["first", "second", "later", "tick"] } });
  controller.abort();

  const again = yield* Effect.promise(() => fetch(`${url}/api/v1/tools/notes.add`, { method: "POST", headers: { ...as(owner), "idempotency-key": "k1" }, body: note("first") }).then((r) => r.json()));
  expect(again).toEqual(added);
}));

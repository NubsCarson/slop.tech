import path from "node:path";
import * as Cloudflare from "@alchemy.run/cloudflare";
import type { Providers } from "@alchemy.run/cloudflare/Providers";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { resolveStage, workerOnlyProviders } from "vibestack/alchemy";
import { controlWorker } from "../src/durable.vibe";
import { cellName } from "@vc/kit";
import { everyCell, notesKey, org, owner, project, stubAreas, stubCredentials } from "../test/stub.vibe";
import { prebuild } from "./build.ts";
import { control } from "./control.ts";

const stage = resolveStage({ mode: "test", cwd: path.resolve(import.meta.dirname, "..") }).stage;
const providers = await workerOnlyProviders<Providers>({ from: import.meta.url });

const stub = Effect.flatMap(Effect.promise(() => prebuild("stub.ts")), (main) =>
  Cloudflare.Worker("ControlStub", { main }, controlWorker(stubAreas, stubCredentials)),
);

const ControlStack = Alchemy.Stack(
  "ControlWorkerdTest",
  { providers, state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* control();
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

const as = (credential: string) => ({ authorization: `Bearer ${credential}`, "content-type": "application/json" });

const session = as(`session:${owner}`);

const note = (text: string) => JSON.stringify({ org, project, text });

test("Work as a team: the control Worker answers its routes in local workerd, and each of the seven cells keeps what a member wrote in its own SQLite (spec/identity/index.md, \"Story: Work as a team\")", Effect.gen(function* () {
  const { control: url, stub } = yield* urls;
  expect(url).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):/);
  const health = yield* Effect.promise(() => fetch(`${url}/api/v1/health`));
  expect({ status: health.status, body: yield* Effect.promise(() => health.json()) }).toEqual({ status: 200, body: { ok: true } });
  const unknown = yield* Effect.promise(() => fetch(`${url}/api/v1/nothing`));
  const streamed = yield* Effect.promise(() => fetch(`${url}/mcp`));
  const anonymous = yield* Effect.promise(() => fetch(`${url}/mcp`, { method: "POST", body: "{}" }));
  expect([unknown.status, streamed.status, streamed.headers.get("allow"), anonymous.status, anonymous.headers.get("www-authenticate")?.includes("oauth-protected-resource")])
    .toEqual([404, 405, "POST", 401, true]);

  const jotted = [];
  for (const cell of everyCell) {
    const headers = cell.kind === "platform" ? as(`staff:${owner}`) : session;
    const reply = yield* Effect.promise(() => fetch(`${stub}/api/v1/tools/notes_jot`, { method: "POST", headers, body: JSON.stringify({ cell: cellName(cell), text: "booted" }) }).then((r) => r.json()));
    jotted.push([cell.kind, reply]);
  }
  expect(jotted).toEqual(everyCell.map((cell) => [cell.kind, { kind: "done", value: { notes: ["booted"] }, before: { notes: [] }, after: { notes: ["booted"] }, seq: 1 }]));
}));

test("Work as a team: a member's notes live in a Durable Object cell with SQLite state, a hibernatable WebSocket, an SSE watch and an alarm (spec/identity/index.md, \"Story: Work as a team\")", Effect.gen(function* () {
  const { stub: url } = yield* urls;
  const add = (text: string, headers: Record<string, string> = session) =>
    Effect.promise(() => fetch(`${url}/api/v1/tools/notes_add`, { method: "POST", headers, body: note(text) }).then((r) => r.json()));
  const added = yield* add("first", { ...session, "idempotency-key": "k1" });
  expect(added).toEqual({ kind: "done", value: { notes: ["first"] }, before: { notes: [] }, after: { notes: ["first"] }, seq: 1 });

  const watched = new URL(`${url}/api/v1/watch`);
  watched.searchParams.set("cell", cellName({ kind: "project", org, project }));
  watched.searchParams.set("area", "notes");
  watched.searchParams.set("key", notesKey);
  const controller = new AbortController();
  const open = (headers: Record<string, string>) => Effect.gen(function* () {
    const sse = yield* Effect.promise(() => fetch(watched, { headers, signal: controller.signal }));
    expect([sse.status, sse.headers.get("content-type")]).toEqual([200, "text/event-stream"]);
    const reader = sse.body!.pipeThrough(new TextDecoderStream()).getReader();
    return () => Effect.promise(async () => {
      let text = "";
      while (!text.includes("\n\n")) text += (await reader.read()).value ?? "";
      return JSON.parse(text.split("data: ")[1]!.split("\n")[0]!) as { readonly seq: number; readonly state: unknown };
    });
  });
  const frame = yield* open(session);
  const agentFrame = yield* open(as(`agent:claude-code:mcp:${owner}`));
  expect(yield* frame()).toEqual({ seq: 1, state: { notes: ["first"] } });
  expect(yield* agentFrame()).toEqual({ seq: 1, state: { notes: ["first"] } });
  yield* add("second");
  expect(yield* frame()).toEqual({ seq: 2, state: { notes: ["first", "second"] } });
  expect(yield* agentFrame()).toEqual({ seq: 2, state: { notes: ["first", "second"] } });
  yield* add("later");
  expect(yield* frame()).toEqual({ seq: 3, state: { notes: ["first", "second", "later"] } });
  expect(yield* frame()).toEqual({ seq: 4, state: { notes: ["first", "second", "later", "tick"] } });
  controller.abort();

  expect(yield* add("first", { ...session, "idempotency-key": "k1" })).toEqual(added);
}));

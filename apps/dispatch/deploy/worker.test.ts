import path from "node:path";
import * as Cloudflare from "@alchemy.run/cloudflare";
import { providers } from "@alchemy.run/cloudflare/Providers";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import { expect } from "vitest";
import { resolveStage } from "vibestack/alchemy";
import { dispatch } from "./dispatch.ts";

const stage = resolveStage({ mode: "test", cwd: path.resolve(import.meta.dirname, "..") }).stage;

const DispatchStack = Alchemy.Stack(
  "DispatchWorkerdTest",
  { providers: providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const routes = yield* Cloudflare.KV.Namespace("DispatchRoutes", {});
    const routesDb = yield* Cloudflare.D1.Database("DispatchRoutesDb", {});
    const tenant = yield* dispatch({ name: "DispatchTenant", entry: "tenant-worker.ts" });
    const gateway = yield* dispatch({
      name: "DispatchGateway",
      entry: "test-worker.ts",
      routes,
      routesDb,
      env: { TENANT: tenant },
    });
    return { url: gateway.url };
  }),
);

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({ providers: providers(), dev: true, sidecar: false, stage });

const stack = beforeAll(deploy(DispatchStack));
afterAll(destroy(DispatchStack));

const gatewayUrl = Effect.gen(function* () {
  const outputs = yield* stack;
  if (!outputs?.url) throw new Error("Missing local workerd Dispatch URL");
  return outputs.url;
});

test(`Preview every change: Dispatch Worker boots in local workerd with KV, D1, and tenant Worker bindings, sanitizes forwarded requests, enforces lifecycle refusals, and resolves custom domains from D1 (spec/hosting/index.md, "Story: Preview every change"; spec/hosting/index.md, "Story: Use my own domain")`, Effect.gen(function* () {
  const url = yield* gatewayUrl;
  expect(url).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):/);

  const health = yield* Effect.promise(() => fetch(`${url}/__test/health`).then((r) => r.json()));
  expect(health).toEqual({ ok: true, hasKv: true, hasD1: true, hasTenant: true });

  const now = Date.now();
  yield* Effect.promise(() =>
    fetch(`${url}/__test/route`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        store: "kv",
        kind: "preview",
        orgSlug: "acme",
        projectSlug: "recipe",
        threadId: "42",
        record: {
          orgId: "org_acme",
          projectId: "prj_recipe",
          scriptName: "tenant-acme-recipe-t42",
          env: "preview",
          status: "active",
          threadId: "42",
          deployedAt: now,
        },
      }),
    }),
  );

  const previewRes = yield* Effect.promise(() =>
    fetch(`${url}/hello`, {
      headers: {
        "x-test-host": "acme--recipe--t42.preview.vibecloud.app",
        "x-test-store": "kv",
        "x-vibecloud-org": "spoofed-org",
        cookie: "vc_session=secret; theme=dark",
      },
    }),
  );
  const previewJson = yield* Effect.promise(() => previewRes.json() as Promise<Record<string, unknown>>);
  expect(previewRes.status).toBe(200);
  expect(previewJson).toEqual({
    ok: true,
    tenant: "workerd-tenant",
    method: "GET",
    pathname: "/hello",
    forwardedHost: "acme--recipe--t42.preview.vibecloud.app",
    vibecloudEnv: "preview",
    spoofedOrg: null,
    cookie: "theme=dark",
  });

  yield* Effect.promise(() =>
    fetch(`${url}/__test/route`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        store: "kv",
        kind: "preview",
        orgSlug: "acme",
        projectSlug: "old",
        threadId: "1",
        record: {
          orgId: "org_acme",
          projectId: "prj_old",
          scriptName: "tenant-acme-old-t1",
          env: "preview",
          status: "active",
          threadId: "1",
          deployedAt: now - 8 * 24 * 60 * 60 * 1000,
        },
      }),
    }),
  );

  const expired = yield* Effect.promise(() =>
    fetch(`${url}/`, {
      headers: { "x-test-host": "acme--old--t1.preview.vibecloud.app", "x-test-store": "kv" },
    }),
  );
  expect(expired.status).toBe(410);

  yield* Effect.promise(() =>
    fetch(`${url}/__test/route`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        store: "d1",
        kind: "domain",
        hostname: "recipes.acme.example",
        record: {
          orgId: "org_acme",
          projectId: "prj_recipe",
          scriptName: "tenant-acme-recipe-prod",
          env: "production",
          status: "active",
          customHostname: "recipes.acme.example",
        },
      }),
    }),
  );

  const customRes = yield* Effect.promise(() =>
    fetch(`${url}/menu`, {
      headers: { "x-test-host": "recipes.acme.example", "x-test-store": "d1" },
    }),
  );
  const customJson = yield* Effect.promise(() => customRes.json() as Promise<Record<string, unknown>>);
  expect(customRes.status).toBe(200);
  expect(customJson.forwardedHost).toBe("recipes.acme.example");
  expect(customJson.vibecloudEnv).toBe("production");

  const telemetry = yield* Effect.promise(() =>
    fetch(`${url}/__test/telemetry`).then((r) => r.json() as Promise<{ readonly usage: ReadonlyArray<unknown>; readonly logs: ReadonlyArray<unknown> }>),
  );
  expect(telemetry.usage.length).toBeGreaterThanOrEqual(3);
  expect(telemetry.logs.length).toBeGreaterThanOrEqual(3);
}));

import { Effect } from "effect";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  assertNoSecrets,
  auditExternalServices,
  computeContractHash,
  createEmulatorControlClient,
  loadManifest,
  NAMESPACE_HEADER,
  resolveManifestStatus,
  SecretLeakError,
  validateCapturedExchange,
} from "vibestack/emulate";
import { startTwins, twinNames, Twins, type TwinName } from "../src/index.ts";
import { replayCapturedExchange, toCapturedExchange } from "./contracts.vibe";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

interface SmokeProbe {
  readonly method: "GET" | "POST";
  readonly subPath: string;
  readonly body?: unknown;
}

const smokeProbes: Readonly<Record<TwinName, SmokeProbe>> = {
  appstore: { method: "GET", subPath: "/v1/apps" },
  artifacts: { method: "GET", subPath: "/client/v4/accounts/acc_1/artifacts/namespaces" },
  boat: { method: "GET", subPath: "/sandboxes" },
  clock: { method: "GET", subPath: "/now" },
  cloudflare: { method: "GET", subPath: "/client/v4/accounts/acc_1/workers/dispatch/namespaces" },
  devices: { method: "GET", subPath: "/v1/sessions/missing" },
  email: { method: "POST", subPath: "/client/v4/accounts/acc_1/email/send", body: {} },
  github: { method: "GET", subPath: "/repos/acme/app" },
  harness: { method: "GET", subPath: "/claude/api/oauth/usage" },
  llm: { method: "GET", subPath: "/openai/v1/models" },
  oauth: { method: "GET", subPath: "/google/.well-known/openid-configuration" },
  play: { method: "POST", subPath: "/androidpublisher/v3/applications/com.example.app/edits", body: {} },
  r2: { method: "GET", subPath: "/client/v4/accounts/acc_1/r2/buckets" },
  railway: { method: "POST", subPath: "/graphql/v2", body: { query: "{ me { id } }" } },
  runners: { method: "GET", subPath: "/v1/jobs/missing" },
  stripe: { method: "GET", subPath: "/v1/customers" },
  telegram: { method: "GET", subPath: "/bot123:bad/getMe" },
  turnstile: { method: "POST", subPath: "/v0/siteverify", body: { secret: "1x0000000000000000000000000000000AA", response: "XXXX.DUMMY.TOKEN.XXXX" } },
  webpush: { method: "POST", subPath: "/push/missing", body: {} },
};

function captureFilesUnder(capturesRoot: string): ReadonlyArray<{ readonly service: string; readonly filePath: string }> {
  if (!fs.existsSync(capturesRoot)) return [];
  const found: Array<{ readonly service: string; readonly filePath: string }> = [];
  for (const dir of fs.readdirSync(capturesRoot, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const serviceDir = path.join(capturesRoot, dir.name);
    for (const file of fs.readdirSync(serviceDir, { withFileTypes: true })) {
      if (file.isFile() && file.name.endsWith(".json")) {
        found.push({ service: dir.name, filePath: path.join(serviceDir, file.name) });
      }
    }
  }
  return found.sort((a, b) => a.filePath.localeCompare(b.filePath));
}

async function withAllTwins<A>(run: (endpoints: Readonly<Record<TwinName, string>>, origin: string) => Promise<A>): Promise<A> {
  return Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { endpoints } = yield* Twins;
        const origin = endpoints.clock.replace(/\/clock$/, "");
        return yield* Effect.tryPromise(() => run(endpoints, origin));
      }).pipe(Effect.provide(startTwins(twinNames))),
    ),
  );
}

describe(`Emulator parity and manifest verification (spec/containers/index.md, "Story: Pay only for seconds that work"; spec/billing/index.md, "Story: Know what everything costs")`, () => {
  it(`registers all 19 services in emulators/manifest.json with zero stale hashes, zero notYet stubs, zero spike duplicates, and passing emulate audit`, () => {
    const manifest = loadManifest(repoRoot);
    const resolved = resolveManifestStatus(repoRoot, manifest);
    const registered = resolved.entries.map((e) => e.service).sort();
    const expected = [...twinNames].sort();

    expect(resolved.exists).toBe(true);
    expect(registered).toEqual(expected);
    expect(resolved.summary.total).toBe(19);
    expect(resolved.summary.stale).toBe(0);

    for (const entry of resolved.entries) {
      expect(entry.missingFiles).toEqual([]);
      expect(entry.contractHash).toBe(computeContractHash(repoRoot, entry.files));
      expect(entry.currentContractHash).toBe(entry.contractHash);
      if (entry.service !== "clock") {
        expect(entry.docsUrl).toMatch(/^https:\/\//);
      }
    }

    const srcDir = path.join(repoRoot, "packages/twins/src");
    const stubHolders = fs
      .readdirSync(srcDir)
      .filter((name) => name !== "twin.vibe" && /\.(?:vibe|ts)$/.test(name))
      .filter((name) => fs.readFileSync(path.join(srcDir, name), "utf8").includes("notYet("));
    expect(stubHolders).toEqual([]);
    expect(fs.existsSync(path.join(repoRoot, "apps/control/deploy/spikes/twins.ts"))).toBe(false);

    const audit = auditExternalServices(repoRoot);
    expect(audit.ok).toBe(true);
    expect(audit.uncovered).toEqual([]);
    expect(audit.warnings).toEqual([]);
  });

  it(`serves all 19 services over live loopback HTTP with per-namespace FaultArmory and request-log isolation`, async () => {
    await withAllTwins(async (endpoints, origin) => {
      const faultClient = createEmulatorControlClient(origin, "parity-fault-ns");
      const cleanClient = createEmulatorControlClient(origin, "parity-clean-ns");

      await fetch(`${origin}/__control/clock`, {
        method: "POST",
        headers: { "content-type": "application/json", [NAMESPACE_HEADER]: "parity-clean-ns" },
        body: JSON.stringify({ advance: 3_600_000 }),
      });

      for (const service of twinNames) {
        const probe = smokeProbes[service];
        const url = `${endpoints[service]}${probe.subPath}`;
        const body = probe.body === undefined ? undefined : JSON.stringify(probe.body);
        const baseHeaders: Record<string, string> = body === undefined ? {} : { "content-type": "application/json" };

        await faultClient.armFault({ path: `/${service}/**`, status: 429, retryAfter: 7, remaining: 1 });
        const faulted = await fetch(url, {
          method: probe.method,
          headers: { ...baseHeaders, [NAMESPACE_HEADER]: "parity-fault-ns" },
          body,
        });
        expect(faulted.status, `${service} should hit armed FaultArmory 429 in parity-fault-ns`).toBe(429);
        expect(faulted.headers.get("retry-after")).toBe("7");

        const clean = await fetch(url, {
          method: probe.method,
          headers: { ...baseHeaders, [NAMESPACE_HEADER]: "parity-clean-ns" },
          body,
        });
        expect(clean.status, `${service} must answer as a real emulator (not 501/429) in parity-clean-ns`).not.toBe(501);
        expect(clean.status).not.toBe(429);
        expect(clean.status).toBeGreaterThanOrEqual(200);
        expect(clean.status).toBeLessThan(500);
      }

      const faultRequests = await faultClient.requests();
      const cleanRequests = await cleanClient.requests();
      expect(faultRequests.length).toBe(19);
      expect(cleanRequests.length).toBe(19);
      expect(faultRequests.every((r) => r.namespace === "parity-fault-ns")).toBe(true);
      expect(cleanRequests.every((r) => r.namespace === "parity-clean-ns")).toBe(true);

      await faultClient.reset();
      const cleanState = await cleanClient.state<{ readonly clock: { readonly offset: number } }>();
      expect(cleanState.clock.offset).toBe(3_600_000);
    });
  });

  it(`enforces secret redaction on captured exchanges and verifies offline parity replay via verifyEmulatorParity`, async () => {
    const fakeSecret = ["sk", "test", "51AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"].join("_");
    const fakeGithub = ["ghp", "abcdefghijklmnopqrstuvwxyz0123456789ABCD"].join("_");
    const redacted = toCapturedExchange({
      label: "redacted sample",
      status: 200,
      contentType: "application/json",
      request: {
        method: "GET",
        url: `https://api.example.test/v1/check?api_key=${fakeSecret}&ok=1`,
        headers: { authorization: `Bearer ${fakeSecret}`, "x-api-key": fakeGithub, accept: "application/json" },
        body: { token: fakeGithub, safe: "value" },
      },
      responseHeaders: { "set-cookie": "session=secret123; HttpOnly", "content-type": "application/json" },
      body: { ok: true, api_key: fakeSecret, id: "obj_123" },
    });

    expect(() => assertNoSecrets(redacted)).not.toThrow();
    expect(JSON.stringify(redacted)).not.toContain(fakeSecret);
    expect(JSON.stringify(redacted)).not.toContain(fakeGithub);
    expect(() => assertNoSecrets({ authorization: `Bearer ${fakeSecret}` })).toThrow(SecretLeakError);

    await withAllTwins(async (endpoints, origin) => {
      const oauthRes = await fetch(`${endpoints.oauth}/google/.well-known/openid-configuration`);
      const oauthCapture = toCapturedExchange({
        label: "google discovery",
        status: oauthRes.status,
        contentType: oauthRes.headers.get("content-type") ?? "application/json",
        request: {
          method: "GET",
          url: `${origin}/oauth/google/.well-known/openid-configuration`,
          headers: { accept: "application/json" },
        },
        responseHeaders: Object.fromEntries(oauthRes.headers.entries()),
        body: await oauthRes.json(),
      });
      const oauthReplay = await replayCapturedExchange(oauthCapture, origin);
      expect(oauthReplay.ok).toBe(true);
      expect(oauthReplay.issues).toEqual([]);

      const stripeRes = await fetch(`${endpoints.stripe}/v1/customers`);
      const stripeCapture = toCapturedExchange({
        label: "stripe unauthorized",
        status: stripeRes.status,
        contentType: stripeRes.headers.get("content-type") ?? "application/json",
        request: {
          method: "GET",
          url: `${origin}/stripe/v1/customers`,
          headers: { accept: "application/json" },
        },
        responseHeaders: Object.fromEntries(stripeRes.headers.entries()),
        body: await stripeRes.json(),
      });
      const stripeReplay = await replayCapturedExchange(stripeCapture, origin);
      expect(stripeReplay.ok).toBe(true);
      expect(stripeReplay.issues).toEqual([]);

      const committed = captureFilesUnder(path.join(repoRoot, "emulators/captures"));
      for (const item of committed) {
        const raw: unknown = JSON.parse(fs.readFileSync(item.filePath, "utf8"));
        const validated = validateCapturedExchange(raw, item.filePath);
        expect(() => assertNoSecrets(validated)).not.toThrow();
        const result = await replayCapturedExchange(validated, origin);
        expect(result.ok, `capture ${item.filePath} must match local emulator`).toBe(true);
      }
    });
  });
});

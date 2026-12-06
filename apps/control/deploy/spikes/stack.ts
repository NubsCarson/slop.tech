import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as D1 from "@alchemy.run/cloudflare/D1";
import * as Workers from "@alchemy.run/cloudflare/Workers";
import * as WorkersForPlatforms from "@alchemy.run/cloudflare/WorkersForPlatforms";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import ts from "typescript";
import { emitModule } from "vibelang/emit";
import type { PermitWindow } from "./rest.ts";
import type * as Spike from "./worker.ts";

export type SpikeTargets = {
  readonly artifactsUrl: string;
  readonly artifactsNamespace: string;
  readonly reposToken: Redacted.Redacted<string>;
  readonly cloudflareUrl: string;
  readonly accountId: string;
  readonly deployerToken: Redacted.Redacted<string>;
  readonly previewsNamespace: string;
  readonly pushBodyLimit: number;
  readonly clockUrl: string;
  readonly cloudflareWindows: readonly [PermitWindow, ...ReadonlyArray<PermitWindow>];
  readonly cloudflareShare: readonly [PermitWindow, ...ReadonlyArray<PermitWindow>];
};

export const cloudflareWindows: SpikeTargets["cloudflareWindows"] = [{ limit: 1_200, windowMs: 5 * 60_000 }];
export const cloudflareShare: SpikeTargets["cloudflareShare"] = [{ limit: 120, windowMs: 5 * 60_000 }];

export type SpikeSecrets = { readonly authSecret: Redacted.Redacted<string>; readonly operatorToken: Redacted.Redacted<string> };

export const freshSecrets = (): SpikeSecrets => ({ authSecret: Redacted.make(randomBytes(32).toString("hex")), operatorToken: Redacted.make(randomBytes(32).toString("hex")) });

export const liveTargets = (env: Readonly<Record<string, string | undefined>>, stage: string): SpikeTargets | undefined => {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const reposToken = env.ARTIFACTS_TOKEN;
  const deployerToken = env.CF_DEPLOYER_TOKEN;
  if (env.VC_SPIKE_PREVIEW !== "1" || !env.CLOUDFLARE_API_TOKEN || !accountId || !reposToken || !deployerToken) return undefined;
  if (reposToken === env.CLOUDFLARE_API_TOKEN || deployerToken === env.CLOUDFLARE_API_TOKEN) return undefined;
  return {
    artifactsUrl: "https://api.cloudflare.com",
    artifactsNamespace: env.VC_SPIKE_ARTIFACTS_NAMESPACE ?? `vc-spike-${stage}`,
    reposToken: Redacted.make(reposToken),
    cloudflareUrl: "https://api.cloudflare.com",
    accountId,
    deployerToken: Redacted.make(deployerToken),
    previewsNamespace: `previews-${stage}`,
    pushBodyLimit: 1024 * 1024,
    clockUrl: "",
    cloudflareWindows,
    cloudflareShare,
  };
};

const controlRoot = path.resolve(import.meta.dirname, "../..");
const compiledRoot = path.join(controlRoot, ".cache/spikes");
const compiledPath = (file: string) => path.join(compiledRoot, path.relative(controlRoot, file)).replace(/\.(ts|vibe)$/, ".js");

const compileForWorkerd = (entry: string) => {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const code = file.endsWith(".vibe") ? emitModule(file).code : ts.transpileModule(readFileSync(file, "utf8"), { fileName: file, compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2024, verbatimModuleSyntax: true } }).outputText;
    for (const [, specifier] of code.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) visit(path.resolve(path.dirname(file), specifier!));
    mkdirSync(path.dirname(compiledPath(file)), { recursive: true });
    writeFileSync(compiledPath(file), code.replace(/(from\s+"\.{1,2}\/[^"]+)\.(ts|vibe)"/g, '$1.js"'));
  };
  visit(entry);
  return compiledPath(entry);
};

const spikeWorker = (db: D1.Database, targets: SpikeTargets, secrets: SpikeSecrets) =>
  Workers.Worker("Spike", {
    main: compileForWorkerd(path.resolve(import.meta.dirname, "worker.ts")),
    workersDev: true,
    dev: { port: 14200 },
    env: {
      DB: db,
      PUSHES: Workers.DurableObject<Spike.PushLedger>("PushLedger", { className: "PushLedger" }),
      PERMITS: Workers.DurableObject<Spike.CloudflarePermits>("CloudflarePermits", { className: "CloudflarePermits" }),
      AUTH_SECRET: secrets.authSecret,
      SPIKE_OPERATOR_TOKEN: secrets.operatorToken,
      ARTIFACTS_URL: targets.artifactsUrl,
      ARTIFACTS_NAMESPACE: targets.artifactsNamespace,
      ARTIFACTS_TOKEN: targets.reposToken,
      CF_API_URL: targets.cloudflareUrl,
      CF_ACCOUNT_ID: targets.accountId,
      CF_DEPLOYER_TOKEN: targets.deployerToken,
      PREVIEWS_NAMESPACE: targets.previewsNamespace,
      PUSH_BODY_LIMIT: String(targets.pushBodyLimit),
      CLOCK_URL: targets.clockUrl,
      CF_REST_WINDOWS: JSON.stringify(targets.cloudflareWindows),
      CF_REST_SHARE: JSON.stringify(targets.cloudflareShare),
    },
  });

export const spikeStack = (targets: SpikeTargets, secrets: SpikeSecrets, live: boolean) =>
  Effect.gen(function* () {
    const db = yield* D1.Database("SpikeAuth");
    if (live) yield* WorkersForPlatforms.DispatchNamespace("Previews", { name: targets.previewsNamespace });
    const worker = yield* spikeWorker(db, targets, secrets);
    return { url: worker.url };
  });

export type SpikeEnv = Workers.InferEnv<ReturnType<typeof spikeWorker>>;

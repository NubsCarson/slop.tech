import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as D1 from "@alchemy.run/cloudflare/D1";
import * as Workers from "@alchemy.run/cloudflare/Workers";
import * as Effect from "effect/Effect";
import ts from "typescript";
import { emitModule } from "vibelang/emit";
import type * as Spike from "./worker.ts";

export type SpikeTwins = {
  readonly artifactsUrl: string;
  readonly artifactsNamespace: string;
  readonly reposToken: string;
  readonly cloudflareUrl: string;
  readonly accountId: string;
  readonly deployerToken: string;
  readonly pushBodyLimit: number;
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

const spikeWorker = (db: D1.Database, twins: SpikeTwins) =>
  Workers.Worker("Spike", {
    main: compileForWorkerd(path.resolve(import.meta.dirname, "worker.ts")),
    workersDev: true,
    env: {
      DB: db,
      PUSHES: Workers.DurableObject<Spike.PushLedger>("PushLedger", { className: "PushLedger" }),
      AUTH_SECRET: "spike-auth-secret-0123456789abcdef0123456789",
      ARTIFACTS_URL: twins.artifactsUrl,
      ARTIFACTS_NAMESPACE: twins.artifactsNamespace,
      ARTIFACTS_TOKEN: twins.reposToken,
      CF_API_URL: twins.cloudflareUrl,
      CF_ACCOUNT_ID: twins.accountId,
      CF_DEPLOYER_TOKEN: twins.deployerToken,
      PREVIEWS_NAMESPACE: "previews-test",
      PUSH_BODY_LIMIT: String(twins.pushBodyLimit),
    },
  });

export const spikeStack = (twins: SpikeTwins) =>
  Effect.gen(function* () {
    const db = yield* D1.Database("SpikeAuth");
    const worker = yield* spikeWorker(db, twins);
    return { url: worker.url };
  });

export type SpikeEnv = Workers.InferEnv<ReturnType<typeof spikeWorker>>;

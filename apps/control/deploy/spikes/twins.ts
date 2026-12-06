import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

export const accountId = "acct-spike";
export const artifactsNamespace = "vc-repos";
export const deployerToken = randomBytes(24).toString("hex");
export const reposToken = randomBytes(24).toString("hex");

type Envelope = { readonly status: number; readonly body: unknown };
const ok = (result: unknown, status = 200): Envelope => ({ status, body: { success: true, errors: [], messages: [], result } });
const refused = (status: number, code: number, message: string): Envelope => ({ status, body: { success: false, errors: [{ code, message }], messages: [], result: null } });

const readBody = (request: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });

const send = (response: ServerResponse, { status, body }: Envelope) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

const listen = (server: Server) =>
  new Promise<string>((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));

const bearerOf = (request: IncomingMessage) => {
  const header = request.headers.authorization ?? "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  if (header.startsWith("Basic ")) return Buffer.from(header.slice(6), "base64").toString().split(":").slice(1).join(":");
  return undefined;
};

const formOf = async (request: IncomingMessage, body: Buffer) =>
  new Request("http://twin", { method: "POST", headers: { "content-type": request.headers["content-type"] ?? "" }, body: new Uint8Array(body) }).formData();

type Token = { readonly repo: string; readonly scope: "read" | "write"; readonly expiresAt: number };
type Repo = { readonly id: string; readonly name: string; readonly createdAt: string };

export function artifactsTwin() {
  const root = mkdtempSync(path.join(tmpdir(), "vc-artifacts-"));
  const repos = new Map<string, Repo>();
  const tokens = new Map<string, Token>();
  const calls: Array<{ readonly method: string; readonly path: string; readonly bytes: number; readonly status: number }> = [];
  const restCalls: Array<{ readonly method: string; readonly path: string }> = [];
  let held: PromiseWithResolvers<void> | undefined;
  let answering: PromiseWithResolvers<void> | undefined;
  let throttledFor: number | undefined;
  let baseUrl = "";

  const remoteOf = (name: string) => `${baseUrl}/git/${artifactsNamespace}/${name}.git`;
  const issue = (repo: string, scope: Token["scope"], ttl: number) => {
    const plaintext = `art_${randomBytes(20).toString("hex")}`;
    const expiresAt = Date.now() + ttl * 1000;
    tokens.set(plaintext, { repo, scope, expiresAt });
    return { id: createHash("sha256").update(plaintext).digest("hex").slice(0, 16), plaintext, scope, expiresAt: new Date(expiresAt).toISOString() };
  };

  const rest = async (request: IncomingMessage, url: URL): Promise<Envelope> => {
    if (bearerOf(request) !== reposToken) return refused(401, 10000, "Authentication error");
    const prefix = `/client/v4/accounts/${accountId}/artifacts/namespaces/${artifactsNamespace}/repos`;
    const body = request.method === "POST" ? JSON.parse((await readBody(request)).toString() || "{}") : {};
    if (url.pathname === prefix && request.method === "POST") {
      const name = String(body.name ?? "");
      if (!/^[A-Za-z0-9._-]{1,100}$/.test(name)) return refused(400, 1003, "INVALID_REPO_NAME");
      if (repos.has(name)) return refused(409, 1001, "ALREADY_EXISTS");
      const init = spawnSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", path.join(root, `${name}.git`)]);
      if (init.status !== 0) return refused(500, 1011, init.stderr.toString());
      spawnSync("git", ["-C", path.join(root, `${name}.git`), "config", "http.receivepack", "true"]);
      const repo = { id: randomBytes(8).toString("hex"), name, createdAt: new Date().toISOString() };
      repos.set(name, repo);
      const token = issue(name, "write", 86_400);
      return ok({ id: repo.id, name, description: null, defaultBranch: "main", remote: remoteOf(name), token: token.plaintext, tokenExpiresAt: token.expiresAt }, 201);
    }
    const tokenRoute = url.pathname.match(new RegExp(`^${prefix}/([^/]+)/tokens$`));
    if (tokenRoute && request.method === "POST") {
      const name = decodeURIComponent(tokenRoute[1]!);
      if (!repos.has(name)) return refused(404, 1002, "NOT_FOUND");
      const ttl = Number(body.ttl ?? 86_400);
      if (!Number.isInteger(ttl) || ttl < 60 || ttl > 31_536_000) return refused(400, 1006, "INVALID_TTL");
      return ok(issue(name, body.scope === "read" ? "read" : "write", ttl), 201);
    }
    const repoRoute = url.pathname.match(new RegExp(`^${prefix}/([^/]+)$`));
    if (repoRoute && request.method === "GET") {
      const repo = repos.get(decodeURIComponent(repoRoute[1]!));
      return repo ? ok({ ...repo, description: null, defaultBranch: "main", remote: remoteOf(repo.name), readOnly: false, source: null, lastPushAt: null, updatedAt: repo.createdAt }) : refused(404, 1002, "NOT_FOUND");
    }
    return refused(404, 7003, "No route for that URI");
  };

  const git = (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const route = url.pathname.match(new RegExp(`^/git/${artifactsNamespace}/([^/]+)\\.git(/.*)$`));
    const name = route?.[1];
    const token = tokens.get(bearerOf(request) ?? "");
    const pushing = url.pathname.endsWith("/git-receive-pack") || url.searchParams.get("service") === "git-receive-pack";
    const allowed = name !== undefined && repos.has(name) && token !== undefined && token.repo === name && token.expiresAt > Date.now() && (!pushing || token.scope === "write");
    if (!allowed || !route) {
      response.writeHead(401, { "www-authenticate": 'Basic realm="Artifacts"' });
      response.end("authentication required");
      return;
    }
    let bytes = 0;
    request.on("data", (chunk: Buffer) => { bytes += chunk.length; });
    const cgi = spawn("git", ["http-backend"], {
      env: {
        PATH: process.env.PATH,
        GIT_PROJECT_ROOT: root,
        GIT_HTTP_EXPORT_ALL: "1",
        REMOTE_USER: "artifacts",
        PATH_INFO: `/${name}.git${route[2]}`,
        REQUEST_METHOD: request.method ?? "GET",
        QUERY_STRING: url.search.slice(1),
        CONTENT_TYPE: request.headers["content-type"] ?? "",
        HTTP_CONTENT_ENCODING: request.headers["content-encoding"] ?? "",
        GIT_PROTOCOL: String(request.headers["git-protocol"] ?? ""),
      },
    });
    cgi.stdin.on("error", () => request.resume());
    request.pipe(cgi.stdin);
    request.on("close", () => {
      if (!request.complete) cgi.kill();
    });
    const receiving = request.method === "POST" && route[2] === "/git-receive-pack";
    const hold = receiving ? held?.promise : undefined;
    if (hold) held = undefined;
    const answered = receiving ? answering : undefined;
    if (answered) answering = undefined;
    const output: Buffer[] = [];
    let head = Buffer.alloc(0);
    let started = false;
    const forward = (chunk: Buffer) => {
      if (started) {
        response.write(chunk);
        return;
      }
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf("\r\n\r\n");
      if (end < 0) return;
      const headers = Object.fromEntries(head.subarray(0, end).toString().split("\r\n").map((line) => [line.slice(0, line.indexOf(":")).toLowerCase(), line.slice(line.indexOf(":") + 1).trim()]));
      const status = Number((headers.status ?? "200").split(" ")[0]);
      delete headers.status;
      calls.push({ method: request.method ?? "GET", path: url.pathname, bytes, status });
      response.writeHead(status, headers);
      response.flushHeaders();
      response.write(head.subarray(end + 4));
      started = true;
      answered?.resolve();
    };
    cgi.stdout.on("data", (chunk: Buffer) => (hold ? output.push(chunk) : forward(chunk)));
    cgi.on("close", () => {
      if (!hold) return response.end();
      hold.then(() => {
        output.forEach(forward);
        response.end();
      });
    });
  };

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://twin");
    if (url.pathname.startsWith("/git/")) return git(request, response, url);
    if (url.pathname === "/__twin/calls") return send(response, { status: 200, body: calls });
    restCalls.push({ method: request.method ?? "GET", path: url.pathname });
    if (throttledFor !== undefined) {
      response.writeHead(429, { "content-type": "application/json", "retry-after": String(throttledFor) });
      response.end(JSON.stringify(refused(429, 971, "Please wait and consider throttling your request speed").body));
      return;
    }
    rest(request, url).then((envelope) => send(response, envelope), (error: unknown) => send(response, refused(500, 1011, String(error))));
  });

  return {
    start: async () => {
      baseUrl = await listen(server);
      return baseUrl;
    },
    calls: () => [...calls],
    restCalls: () => [...restCalls],
    answeredNextReceivePack: () => {
      answering = Promise.withResolvers<void>();
      return answering.promise;
    },
    throttle: (retryAfterSeconds: number | undefined) => {
      throttledFor = retryAfterSeconds;
    },
    holdNextReceivePack: () => {
      held = Promise.withResolvers<void>();
      return held.resolve;
    },
    refsOf: (name: string) => spawnSync("git", ["-C", path.join(root, `${name}.git`), "for-each-ref", "--format=%(refname) %(objectname)"]).stdout.toString().trim(),
    stop: () => {
      server.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

type Upload = { readonly scriptName: string; readonly manifest: Record<string, { readonly hash: string; readonly size: number }>; readonly pending: Set<string>; readonly completion: string };
type MigrationStep = { readonly new_sqlite_classes?: ReadonlyArray<string>; readonly new_classes?: ReadonlyArray<string>; readonly deleted_classes?: ReadonlyArray<string> };
export type Uploaded = {
  readonly namespace: string;
  readonly script: string;
  readonly etag: string;
  readonly mainModule: string;
  readonly classes: ReadonlyArray<string>;
  readonly migratedClasses: ReadonlyArray<string>;
  readonly migrationTag: string | undefined;
  readonly bindings: ReadonlyArray<{ readonly type: string; readonly name: string; readonly class_name?: string }>;
  readonly assets: Record<string, Buffer | undefined>;
  readonly tags: ReadonlyArray<string>;
};

export function cloudflareTwin() {
  const sessions = new Map<string, Upload>();
  const assets = new Map<string, Buffer>();
  const scripts = new Map<string, Uploaded>();
  const calls: Array<{ readonly method: string; readonly path: string; readonly status: number }> = [];
  const base = `/client/v4/accounts/${accountId}/workers`;

  const handle = async (request: IncomingMessage, url: URL, body: Buffer): Promise<Envelope> => {
    const session = url.pathname.match(new RegExp(`^${base}/dispatch/namespaces/([^/]+)/scripts/([^/]+)/assets-upload-session$`));
    if (session && request.method === "POST") {
      if (bearerOf(request) !== deployerToken) return refused(403, 10000, "Authentication error");
      const manifest = JSON.parse(body.toString()).manifest as Upload["manifest"];
      const malformed = Object.entries(manifest).find(([file, entry]) => !file.startsWith("/") || !/^[0-9a-f]{32}$/.test(entry.hash) || !Number.isInteger(entry.size));
      if (malformed) return refused(400, 10021, `invalid manifest entry ${malformed[0]}`);
      const missing = [...new Set(Object.values(manifest).map((entry) => entry.hash))].filter((hash) => !assets.has(hash));
      const completion = `completion.${randomBytes(12).toString("hex")}`;
      const jwt = missing.length ? `upload.${randomBytes(12).toString("hex")}` : completion;
      sessions.set(jwt, { scriptName: session[2]!, manifest, pending: new Set(missing), completion });
      sessions.set(completion, { scriptName: session[2]!, manifest, pending: new Set(), completion });
      return ok({ jwt, buckets: missing.length ? [missing] : [] });
    }
    if (url.pathname === `${base}/assets/upload` && request.method === "POST") {
      const upload = sessions.get(bearerOf(request) ?? "");
      if (!upload || upload.completion === bearerOf(request)) return refused(401, 10001, "invalid upload token");
      if (url.searchParams.get("base64") !== "true") return refused(400, 10022, "base64=true is required");
      const form = await formOf(request, body);
      for (const [hash, value] of form.entries()) {
        if (!upload.pending.has(hash) || typeof value === "string") return refused(400, 10023, `unexpected part ${hash}`);
        assets.set(hash, Buffer.from(await value.text(), "base64"));
        upload.pending.delete(hash);
      }
      return upload.pending.size ? ok({}, 202) : ok({ jwt: upload.completion }, 201);
    }
    const script = url.pathname.match(new RegExp(`^${base}/dispatch/namespaces/([^/]+)/scripts/([^/]+)$`));
    if (script && request.method === "GET") {
      if (bearerOf(request) !== deployerToken) return refused(403, 10000, "Authentication error");
      const existing = scripts.get(`${script[1]}/${script[2]}`);
      if (!existing) return refused(404, 10007, "This Worker does not exist on your account.");
      return ok({ dispatch_namespace: existing.namespace, script: { id: existing.script, etag: existing.etag, ...(existing.migrationTag ? { migration_tag: existing.migrationTag } : {}) } });
    }
    if (script && request.method === "PUT") {
      if (bearerOf(request) !== deployerToken) return refused(403, 10000, "Authentication error");
      const form = await formOf(request, body);
      const metadataPart = form.get("metadata");
      if (metadataPart === null) return refused(400, 10021, "metadata part is required");
      const metadata = JSON.parse(typeof metadataPart === "string" ? metadataPart : await metadataPart.text());
      const main = form.get(metadata.main_module);
      if (main === null || typeof main === "string" || main.type !== "application/javascript+module") return refused(400, 10021, "main_module must name a part of type application/javascript+module");
      const code = await main.text();
      const exported = [...code.matchAll(/export\s+class\s+(\w+)/g)].map((match) => match[1]!);
      const bindings = metadata.bindings as Uploaded["bindings"];
      const existing = scripts.get(`${script[1]}/${script[2]}`);
      const migrations = metadata.migrations as { readonly old_tag?: string; readonly new_tag?: string; readonly steps?: ReadonlyArray<MigrationStep> } & MigrationStep | undefined;
      if (migrations && migrations.old_tag !== existing?.migrationTag) return refused(400, 10079, `Migration tag precondition failed; current tag is ${existing?.migrationTag ?? "unset"}, old_tag is ${migrations.old_tag ?? "unset"}`);
      const steps = migrations ? (migrations.steps ?? [migrations]) : [];
      let migrated = [...(existing?.migratedClasses ?? [])];
      for (const step of steps) {
        const created = [...(step.new_sqlite_classes ?? []), ...(step.new_classes ?? [])];
        const again = created.find((className) => migrated.includes(className));
        if (again) return refused(400, 10074, `Cannot create Durable Object class ${again}: it already exists`);
        migrated = [...migrated.filter((className) => !(step.deleted_classes ?? []).includes(className)), ...created];
      }
      const unbacked = bindings.filter((binding) => binding.type === "durable_object_namespace" && !(exported.includes(binding.class_name ?? "") && migrated.includes(binding.class_name ?? "")));
      if (unbacked.length) return refused(400, 10074, `Durable Object class ${unbacked[0]!.class_name} is not exported and migrated`);
      const upload = metadata.assets ? sessions.get(metadata.assets.jwt) : undefined;
      if (metadata.assets && (!upload || upload.completion !== metadata.assets.jwt || upload.scriptName !== script[2])) return refused(400, 10021, "assets.jwt is not a completion token for this script");
      if (upload && bindings.every((binding) => binding.type !== "assets")) return refused(400, 10021, "assets uploaded without an assets binding");
      const etag = createHash("sha256").update(code).digest("hex");
      const uploaded: Uploaded = {
        namespace: script[1]!,
        script: script[2]!,
        etag,
        mainModule: code,
        classes: exported,
        migratedClasses: migrated,
        migrationTag: migrations?.new_tag ?? existing?.migrationTag,
        bindings,
        assets: Object.fromEntries(Object.entries(upload?.manifest ?? {}).map(([file, entry]) => [file, assets.get(entry.hash)])),
        tags: metadata.tags ?? [],
      };
      scripts.set(`${script[1]}/${script[2]}`, uploaded);
      return ok({ id: script[2], etag, has_assets: upload !== undefined, has_modules: true });
    }
    return refused(404, 7003, "No route for that URI");
  };

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://twin");
    readBody(request)
      .then((body) => handle(request, url, body))
      .catch((error: unknown) => refused(500, 10013, String(error)))
      .then((envelope) => {
        calls.push({ method: request.method ?? "GET", path: url.pathname, status: envelope.status });
        send(response, envelope);
      });
  });

  return {
    start: () => listen(server),
    calls: () => [...calls],
    script: (namespace: string, name: string) => scripts.get(`${namespace}/${name}`),
    stop: () => server.close(),
  };
}
